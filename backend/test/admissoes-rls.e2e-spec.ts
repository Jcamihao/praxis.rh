import { randomUUID } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import { AuditoriaService } from '../src/auditoria/auditoria.service';
import { CriptografiaService } from '../src/criptografia/criptografia.service';
import { EmpresasService } from '../src/empresas/empresas.service';
import { LinkCandidatoService } from '../src/links/link-candidato.service';
import { ModelosService } from '../src/modelos/modelos.service';
import { PessoasService } from '../src/pessoas/pessoas.service';
import { PrismaService } from '../src/prisma/prisma.service';
import { TenantPrismaService } from '../src/prisma/tenant-prisma.service';
import { AdmissoesService } from '../src/admissoes/admissoes.service';
import { apagarEscritorios } from './acesso-owner';
import { criarEscritorio, criarUsuario } from './auth-fixtures';

// Serial: confere catalogo (pg_class, pg_policies, FKs) e privilegios. Papel praxis_rh_app (sujeito a RLS).
if (!process.env.DATABASE_URL_OWNER) {
  throw new Error(
    'DATABASE_URL_OWNER ausente: teste de RLS exige o papel praxis_rh_owner (ver backend/.env.example)',
  );
}

function comLimite1(url: string) {
  const u = new URL(url);
  u.searchParams.set('connection_limit', '1');
  return u.toString();
}

// connection_limit=1: toda consulta reusa a MESMA conexao (o contexto deixado por um run aparece na seguinte).
const prisma = new PrismaClient({
  datasources: { db: { url: comLimite1(process.env.DATABASE_URL!) } },
});
const tenant = new TenantPrismaService(prisma as unknown as PrismaService);
const auditoria = new AuditoriaService();
const modelos = new ModelosService(tenant, auditoria);
const empresas = new EmpresasService(tenant, auditoria, modelos);
const pessoas = new PessoasService(
  tenant,
  auditoria,
  new CriptografiaService(),
);
const admissoes = new AdmissoesService(
  tenant,
  auditoria,
  modelos,
  pessoas,
  new LinkCandidatoService(auditoria),
);

const sufixo = randomUUID().slice(0, 8);
let A: string;
let B: string;
let admissaoA: string;
let empresaA: string;
let pessoaA: string;

beforeAll(async () => {
  A = await criarEscritorio(`AA-${sufixo}`);
  B = await criarEscritorio(`AB-${sufixo}`);
  const usuarioA = await criarUsuario(A, {
    nome: 'Ana A',
    email: `ana-adm-rls-${sufixo}@escritorio.com`,
  });
  empresaA = (
    await empresas.criar(A, usuarioA.id, {
      nome: 'Empresa A',
      cnpj: '11222333000181',
    })
  ).id;
  pessoaA = (await pessoas.criar(A, usuarioA.id, 'Pessoa de A')).id;
  admissaoA = (
    await admissoes.criar(A, usuarioA.id, {
      empresaClienteId: empresaA,
      pessoaId: pessoaA,
      cargo: 'Auxiliar',
      dataInicio: '2026-12-15',
    })
  ).id;
});

afterAll(async () => {
  await apagarEscritorios([A, B]);
  await prisma.$disconnect();
});

const TABELAS = ['Admissao', 'DocumentoEnviado', 'LinkCandidato'];

describe('RLS das tabelas de admissao', () => {
  it('sem contexto de tenant, SELECT das tres tabelas devolve zero linhas (sem erro)', async () => {
    await expect(prisma.admissao.findMany()).resolves.toEqual([]);
    await expect(prisma.documentoEnviado.findMany()).resolves.toEqual([]);
    await expect(prisma.linkCandidato.findMany()).resolves.toEqual([]);
  });

  it('sob o contexto de B, a admissao de A nao aparece; sob A, aparece', async () => {
    expect(
      await tenant.run(B, (tx) =>
        tx.admissao.findFirst({ where: { id: admissaoA } }),
      ),
    ).toBeNull();
    expect(
      await tenant.run(B, (tx) =>
        tx.documentoEnviado.findMany({ where: { admissaoId: admissaoA } }),
      ),
    ).toEqual([]);
    expect(
      await tenant.run(B, (tx) =>
        tx.linkCandidato.findMany({ where: { admissaoId: admissaoA } }),
      ),
    ).toEqual([]);
    expect(
      await tenant.run(A, (tx) =>
        tx.admissao.findMany({ select: { id: true } }),
      ),
    ).toEqual([{ id: admissaoA }]);
  });

  it('INSERT de admissao com escritorioId de B, sob A, e barrado (WITH CHECK)', async () => {
    await expect(
      tenant.run(A, (tx) =>
        tx.admissao.createMany({
          data: [
            {
              id: randomUUID(),
              escritorioId: B,
              empresaClienteId: empresaA,
              pessoaId: pessoaA,
              cargo: 'Intrusa',
              dataInicio: new Date('2026-12-15T00:00:00Z'),
              status: 'AGUARDANDO_CANDIDATO',
              criadoPorId: randomUUID(),
            },
          ],
        }),
      ),
    ).rejects.toThrow(/row-level security/);
  });

  it('INSERT de documento e de link com escritorioId de B, sob A, e barrado (WITH CHECK)', async () => {
    await expect(
      tenant.run(A, (tx) =>
        tx.documentoEnviado.createMany({
          data: [
            {
              id: randomUUID(),
              escritorioId: B,
              admissaoId: admissaoA,
              tipo: 'CPF',
              obrigatorio: true,
              status: 'PENDENTE',
            },
          ],
        }),
      ),
    ).rejects.toThrow(/row-level security/);
    await expect(
      tenant.run(A, (tx) =>
        tx.linkCandidato.createMany({
          data: [
            {
              id: randomUUID(),
              escritorioId: B,
              admissaoId: admissaoA,
              hashToken: 'b'.repeat(64),
              expiraEm: new Date(),
            },
          ],
        }),
      ),
    ).rejects.toThrow(/row-level security/);
  });

  it('INSERT com escritorioId vazio, sem contexto, e barrado pela RLS (NULLIF), nao pela FK', async () => {
    await expect(
      prisma.admissao.create({
        data: {
          id: randomUUID(),
          escritorioId: '',
          empresaClienteId: empresaA,
          pessoaId: pessoaA,
          cargo: 'Sem dono',
          dataInicio: new Date('2026-12-15T00:00:00Z'),
          status: 'AGUARDANDO_CANDIDATO',
          criadoPorId: randomUUID(),
        },
      }),
    ).rejects.toThrow(/row-level security/);
  });

  it('policy tenant_isolation declara USING e WITH CHECK explicitos, com NULLIF, nas tres tabelas', async () => {
    for (const tabela of TABELAS) {
      const linhas = await prisma.$queryRaw<
        { qual: string; with_check: string | null }[]
      >`
        SELECT qual, with_check FROM pg_policies
        WHERE policyname = 'tenant_isolation' AND tablename = ${tabela}`;
      expect(linhas).toHaveLength(1);
      expect(linhas[0].qual).toContain('NULLIF');
      expect(linhas[0].with_check).toBe(linhas[0].qual);
    }
  });

  it('RLS ENABLE e FORCE nas tres tabelas', async () => {
    const linhas = await prisma.$queryRaw<
      {
        relname: string;
        relrowsecurity: boolean;
        relforcerowsecurity: boolean;
      }[]
    >`SELECT relname, relrowsecurity, relforcerowsecurity FROM pg_class
      WHERE relname IN ('Admissao', 'DocumentoEnviado', 'LinkCandidato')`;
    expect(linhas).toHaveLength(3);
    for (const linha of linhas) {
      expect(linha.relrowsecurity).toBe(true);
      expect(linha.relforcerowsecurity).toBe(true);
    }
  });
});

describe('integridade das tabelas de admissao', () => {
  it('FK composta: admissao de B apontando para empresa de A e recusada (contexto de B)', async () => {
    await expect(
      tenant.run(B, (tx) =>
        tx.admissao.create({
          data: {
            id: randomUUID(),
            escritorioId: B,
            empresaClienteId: empresaA,
            pessoaId: pessoaA,
            cargo: 'Cruzada',
            dataInicio: new Date('2026-12-15T00:00:00Z'),
            status: 'AGUARDANDO_CANDIDATO',
            criadoPorId: randomUUID(),
          },
        }),
      ),
    ).rejects.toThrow(/Admissao_empresaClienteId_escritorioId_fkey/);
  });

  it('FK composta: documento de B apontando para admissao de A e recusado (contexto de B)', async () => {
    await expect(
      tenant.run(B, (tx) =>
        tx.documentoEnviado.create({
          data: {
            id: randomUUID(),
            escritorioId: B,
            admissaoId: admissaoA,
            tipo: 'OUTRO_TIPO',
            obrigatorio: true,
            status: 'PENDENTE',
          },
        }),
      ),
    ).rejects.toThrow(/DocumentoEnviado_admissaoId_escritorioId_fkey/);
  });

  it('FK composta: documento de A com arquivo de B e recusado (arquivoId + escritorioId)', async () => {
    const arquivoB = randomUUID();
    await tenant.run(B, (tx) =>
      tx.arquivo.create({
        data: {
          id: arquivoB,
          escritorioId: B,
          conteudoCifrado: Buffer.from('x'),
        },
      }),
    );
    await expect(
      tenant.run(A, (tx) =>
        tx.documentoEnviado.create({
          data: {
            id: randomUUID(),
            escritorioId: A,
            admissaoId: admissaoA,
            tipo: 'OUTRO_TIPO',
            obrigatorio: true,
            status: 'ENVIADO',
            arquivoId: arquivoB,
          },
        }),
      ),
    ).rejects.toThrow(/DocumentoEnviado_arquivoId_escritorioId_fkey/);
  });

  it('CHECK recusa status fora da lista nas duas tabelas de estado', async () => {
    await expect(
      tenant.run(A, (tx) =>
        tx.admissao.updateMany({
          where: { id: admissaoA },
          data: { status: 'FOO' },
        }),
      ),
    ).rejects.toThrow(/Admissao_status_check/);
    await expect(
      tenant.run(A, (tx) =>
        tx.documentoEnviado.create({
          data: {
            id: randomUUID(),
            escritorioId: A,
            admissaoId: admissaoA,
            tipo: 'RG_CNH',
            obrigatorio: true,
            status: 'FOO',
          },
        }),
      ),
    ).rejects.toThrow(/DocumentoEnviado_status_check/);
  });

  it('um documento por tipo em cada admissao (unique admissaoId + tipo)', async () => {
    await expect(
      tenant.run(A, (tx) =>
        tx.documentoEnviado.create({
          data: {
            id: randomUUID(),
            escritorioId: A,
            admissaoId: admissaoA,
            tipo: 'RG_CNH',
            obrigatorio: true,
            status: 'PENDENTE',
          },
        }),
      ),
    ).rejects.toThrow(/DocumentoEnviado_admissaoId_tipo_key|Unique constraint/);
  });

  it('hashToken unico: o mesmo hash em outro link e recusado', async () => {
    const existente = await tenant.run(A, (tx) =>
      tx.linkCandidato.findFirstOrThrow({ where: { admissaoId: admissaoA } }),
    );
    await expect(
      tenant.run(A, (tx) =>
        tx.linkCandidato.create({
          data: {
            id: randomUUID(),
            escritorioId: A,
            admissaoId: admissaoA,
            hashToken: existente.hashToken,
            expiraEm: new Date(Date.now() + 1000),
          },
        }),
      ),
    ).rejects.toThrow(/Unique constraint/);
  });

  it('CHECK recusa hashToken que nao e SHA-256 hex', async () => {
    await expect(
      tenant.run(A, (tx) =>
        tx.linkCandidato.create({
          data: {
            id: randomUUID(),
            escritorioId: A,
            admissaoId: admissaoA,
            hashToken: 'token-em-claro',
            expiraEm: new Date(Date.now() + 1000),
          },
        }),
      ),
    ).rejects.toThrow(/LinkCandidato_hashToken_check/);
  });
});

describe('privilegios do app nas tabelas de admissao', () => {
  it('UPDATE de pessoaId e de expiraEm, e DELETE de admissao e de documento, sao negados', async () => {
    await expect(
      tenant.run(
        A,
        (tx) =>
          tx.$executeRaw`UPDATE "Admissao" SET "pessoaId" = ${pessoaA} WHERE "id" = ${admissaoA}`,
      ),
    ).rejects.toThrow(/permission denied/);
    await expect(
      tenant.run(
        A,
        (tx) =>
          tx.$executeRaw`UPDATE "LinkCandidato" SET "expiraEm" = now() WHERE "admissaoId" = ${admissaoA}`,
      ),
    ).rejects.toThrow(/permission denied/);
    await expect(
      tenant.run(
        A,
        (tx) =>
          tx.$executeRaw`DELETE FROM "Admissao" WHERE "id" = ${admissaoA}`,
      ),
    ).rejects.toThrow(/permission denied/);
    await expect(
      tenant.run(
        A,
        (tx) =>
          tx.$executeRaw`DELETE FROM "DocumentoEnviado" WHERE "admissaoId" = ${admissaoA}`,
      ),
    ).rejects.toThrow(/permission denied/);
  });

  it('UPDATE de cargo e de hashToken, e DELETE de link, sao negados', async () => {
    await expect(
      tenant.run(
        A,
        (tx) =>
          tx.$executeRaw`UPDATE "Admissao" SET "cargo" = 'x' WHERE "id" = ${admissaoA}`,
      ),
    ).rejects.toThrow(/permission denied/);
    await expect(
      tenant.run(
        A,
        (tx) =>
          tx.$executeRaw`UPDATE "LinkCandidato" SET "hashToken" = 'x' WHERE "admissaoId" = ${admissaoA}`,
      ),
    ).rejects.toThrow(/permission denied/);
    await expect(
      tenant.run(
        A,
        (tx) =>
          tx.$executeRaw`DELETE FROM "LinkCandidato" WHERE "admissaoId" = ${admissaoA}`,
      ),
    ).rejects.toThrow(/permission denied/);
  });

  it('SELECT ... FOR NO KEY UPDATE funciona para o app (serializa o link e o estado)', async () => {
    const linhas = await tenant.run(
      A,
      (tx) =>
        tx.$queryRaw<
          { id: string }[]
        >`SELECT "id" FROM "Admissao" WHERE "id" = ${admissaoA} FOR NO KEY UPDATE`,
    );
    expect(linhas).toEqual([{ id: admissaoA }]);
  });
});
