import { createHash, randomUUID } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import { AdmissoesService } from '../src/admissoes/admissoes.service';
import { AuditoriaService } from '../src/auditoria/auditoria.service';
import { CriptografiaService } from '../src/criptografia/criptografia.service';
import { EmpresasService } from '../src/empresas/empresas.service';
import { LinkCandidatoService } from '../src/links/link-candidato.service';
import { ModelosService } from '../src/modelos/modelos.service';
import { PessoasService } from '../src/pessoas/pessoas.service';
import { PrismaService } from '../src/prisma/prisma.service';
import { TenantPrismaService } from '../src/prisma/tenant-prisma.service';
import { apagarEscritorios } from './acesso-owner';
import { criarEscritorio, criarUsuario } from './auth-fixtures';

// Serial: confere a policy link_por_hash (catalogo) e o comportamento sob o papel praxis_rh_app.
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

// connection_limit=1: o contexto de uma transacao anterior, se vazasse, apareceria na seguinte.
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
const hashDe = (t: string) => createHash('sha256').update(t).digest('hex');
let A: string;
let B: string;
let tokenA: string;
let admissaoA: string;
let admissaoB: string;

beforeAll(async () => {
  A = await criarEscritorio(`PRA-${sufixo}`);
  B = await criarEscritorio(`PRB-${sufixo}`);
  const usuarioA = await criarUsuario(A, {
    nome: 'Ana A',
    email: `pub-rls-a-${sufixo}@escritorio.com`,
  });
  const usuarioB = await criarUsuario(B, {
    nome: 'Ana B',
    email: `pub-rls-b-${sufixo}@escritorio.com`,
  });
  const empresaA = (
    await empresas.criar(A, usuarioA.id, {
      nome: 'Empresa A',
      cnpj: '11222333000181',
    })
  ).id;
  const empresaB = (
    await empresas.criar(B, usuarioB.id, {
      nome: 'Empresa B',
      cnpj: '11222333000181',
    })
  ).id;
  const pessoaA = (await pessoas.criar(A, usuarioA.id, 'Pessoa A')).id;
  const pessoaB = (await pessoas.criar(B, usuarioB.id, 'Pessoa B')).id;
  const criadaA = await admissoes.criar(A, usuarioA.id, {
    empresaClienteId: empresaA,
    pessoaId: pessoaA,
    cargo: 'Auxiliar',
    dataInicio: '2026-12-15',
  });
  tokenA = criadaA.token;
  admissaoA = criadaA.id;
  admissaoB = (
    await admissoes.criar(B, usuarioB.id, {
      empresaClienteId: empresaB,
      pessoaId: pessoaB,
      cargo: 'Auxiliar',
      dataInicio: '2026-12-15',
    })
  ).id;
});

afterAll(async () => {
  await apagarEscritorios([A, B]);
  await prisma.$disconnect();
});

describe('policy link_por_hash (catalogo)', () => {
  it('e so SELECT e compara o hash com app.link_hash', async () => {
    const linhas = await prisma.$queryRaw<
      { cmd: string; qual: string; permissive: string }[]
    >`
      SELECT cmd, qual, permissive FROM pg_policies
      WHERE tablename = 'LinkCandidato' AND policyname = 'link_por_hash'`;
    expect(linhas).toHaveLength(1);
    expect(linhas[0].cmd).toBe('SELECT');
    expect(linhas[0].qual).toContain('app.link_hash');
    expect(linhas[0].qual).toContain('hashToken');
    expect(linhas[0].qual).not.toBe('true');
  });
});

describe('sob o papel praxis_rh_app', () => {
  it('sem app.link_hash, SELECT em LinkCandidato devolve zero linhas (sem erro)', async () => {
    await expect(prisma.linkCandidato.findMany()).resolves.toEqual([]);
  });

  it('com o hash certo, so a linha daquele link aparece, antes de assumir escritorio', async () => {
    const achadas = await tenant.runLink(hashDe(tokenA), (tx) =>
      tx.linkCandidato.findMany(),
    );
    expect(achadas).toHaveLength(1);
    expect(achadas[0].admissaoId).toBe(admissaoA);
  });

  it('hash que nao e de nenhum link: zero linhas', async () => {
    const achadas = await tenant.runLink('c'.repeat(64), (tx) =>
      tx.linkCandidato.findMany(),
    );
    expect(achadas).toEqual([]);
  });

  it('sem escritorio assumido, nao le Admissao nem DocumentoEnviado', async () => {
    const { admissao, documento } = await tenant.runLink(
      hashDe(tokenA),
      async (tx) => ({
        admissao: await tx.admissao.findMany(),
        documento: await tx.documentoEnviado.findMany(),
      }),
    );
    expect(admissao).toEqual([]);
    expect(documento).toEqual([]);
  });

  it('assumirDono do escritorio lido da linha: passa a ver so as admissoes dele', async () => {
    const visiveis = await tenant.runLink(
      hashDe(tokenA),
      async (tx, assumirDono) => {
        const linha = await tx.linkCandidato.findFirst({
          where: { hashToken: hashDe(tokenA) },
        });
        await assumirDono(linha!.escritorioId);
        return tx.admissao.findMany({ select: { id: true } });
      },
    );
    expect(visiveis).toEqual([{ id: admissaoA }]);
    expect(visiveis.some((v) => v.id === admissaoB)).toBe(false);
  });

  it('UPDATE pelo caminho do hash, sem escritorio assumido, nao altera nada', async () => {
    const atualizadas = await tenant.runLink(hashDe(tokenA), (tx) =>
      tx.linkCandidato.updateMany({
        where: { hashToken: hashDe(tokenA) },
        data: { usadoEm: new Date() },
      }),
    );
    expect(atualizadas.count).toBe(0);
  });

  it('INSERT de link pelo caminho do hash e barrado (so SELECT)', async () => {
    await expect(
      tenant.runLink('d'.repeat(64), (tx) =>
        tx.linkCandidato.create({
          data: {
            escritorioId: A,
            admissaoId: admissaoA,
            hashToken: 'd'.repeat(64),
            expiraEm: new Date(Date.now() + 60000),
          },
        }),
      ),
    ).rejects.toThrow(/row-level security/);
  });

  it('hash fora do formato nao chega ao banco', async () => {
    await expect(
      tenant.runLink("x' OR '1'='1", (tx) => tx.linkCandidato.findMany()),
    ).rejects.toThrow('hashLink invalido');
  });
});
