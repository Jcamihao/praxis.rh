import { randomUUID } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import { AuditoriaService } from '../src/auditoria/auditoria.service';
import {
  aadDe,
  CriptografiaService,
} from '../src/criptografia/criptografia.service';
import { PessoasService } from '../src/pessoas/pessoas.service';
import { PrismaService } from '../src/prisma/prisma.service';
import { TenantPrismaService } from '../src/prisma/tenant-prisma.service';
import { apagarEscritorios } from './acesso-owner';
import { criarEscritorio, criarUsuario } from './auth-fixtures';

// Serial: confere catalogo (pg_class, pg_policies, FKs). Postgres real, papel praxis_rh_app (sujeito a RLS).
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

// connection_limit=1: toda consulta reusa a MESMA conexao (o contexto deixado por um run aparece
// na consulta seguinte).
const prisma = new PrismaClient({
  datasources: { db: { url: comLimite1(process.env.DATABASE_URL!) } },
});
const tenant = new TenantPrismaService(prisma as unknown as PrismaService);
const pessoas = new PessoasService(
  tenant,
  new AuditoriaService(),
  new CriptografiaService(),
);

const sufixo = randomUUID().slice(0, 8);
const CPF = '52998224725';
let A: string;
let B: string;
let pessoaA: string;
let usuarioA: string;

beforeAll(async () => {
  A = await criarEscritorio(`PA-${sufixo}`);
  B = await criarEscritorio(`PB-${sufixo}`);
  usuarioA = (
    await criarUsuario(A, {
      nome: 'Ana A',
      email: `ana-rls-${sufixo}@escritorio.com`,
    })
  ).id;
  pessoaA = (await pessoas.criar(A, usuarioA, 'Pessoa de A')).id;
  await tenant.run(A, (tx) =>
    pessoas.salvarDados(tx, A, pessoaA, {
      cpf: CPF,
      rg: '12.345.678-9',
      nascimento: '1990-05-17',
      endereco: 'Rua Exemplo, 100, Centro',
      telefone: '11999990000',
    }),
  );
});

afterAll(async () => {
  await apagarEscritorios([A, B]);
  await prisma.$disconnect();
});

describe('RLS de Pessoa', () => {
  it('sem contexto de tenant, SELECT devolve zero linhas (sem erro)', async () => {
    await expect(prisma.pessoa.findMany()).resolves.toEqual([]);
  });

  it('sob o contexto de B, a pessoa de A nao aparece (id existe, mas e de outro escritorio)', async () => {
    const achada = await tenant.run(B, (tx) =>
      tx.pessoa.findFirst({ where: { id: pessoaA } }),
    );
    expect(achada).toBeNull();
    expect(await tenant.run(B, (tx) => tx.pessoa.findMany())).toEqual([]);
  });

  it('sob o contexto de A, a pessoa de A aparece', async () => {
    const vistas = await tenant.run(A, (tx) => tx.pessoa.findMany());
    expect(vistas.map((p) => p.id)).toEqual([pessoaA]);
  });

  it('INSERT com escritorioId de B, sob o contexto de A, e barrado (WITH CHECK; createMany nao usa RETURNING)', async () => {
    await expect(
      tenant.run(A, (tx) =>
        tx.pessoa.createMany({
          data: [{ id: randomUUID(), escritorioId: B, nome: 'Intrusa' }],
        }),
      ),
    ).rejects.toThrow(/row-level security/);
  });

  it('INSERT com escritorioId vazio, sem contexto, e barrado pela RLS (NULLIF), nao pela FK', async () => {
    await expect(
      prisma.pessoa.create({
        data: { id: randomUUID(), escritorioId: '', nome: 'Sem dono' },
      }),
    ).rejects.toThrow(/row-level security/);
  });

  it('UPDATE de dado do candidato sob o contexto de B nao altera a pessoa de A', async () => {
    await tenant.run(B, (tx) =>
      tx.pessoa.updateMany({
        where: { id: pessoaA },
        data: { rg: 'invasor' },
      }),
    );
    const linha = await tenant.run(A, (tx) =>
      tx.pessoa.findFirst({ where: { id: pessoaA } }),
    );
    expect(linha?.rg?.startsWith('v1.')).toBe(true);
    expect(linha?.rg).not.toBe('invasor');
  });

  it('a coluna cpf gravada no banco e o valor cifrado, nunca o CPF em claro', async () => {
    const linha = await tenant.run(A, (tx) =>
      tx.pessoa.findFirst({ where: { id: pessoaA } }),
    );
    expect(linha?.cpf?.startsWith('v1.')).toBe(true);
    expect(linha?.cpf).not.toContain(CPF);
    expect(linha?.nome).not.toContain('Pessoa de A');
  });

  it('o valor gravado decifra, com o AAD tabela|coluna|id|escritorio, para o texto original', async () => {
    const dados = await tenant.run(A, (tx) => pessoas.ler(tx, A, pessoaA));
    expect(dados).toEqual({
      id: pessoaA,
      nome: 'Pessoa de A',
      cpf: CPF,
      rg: '12.345.678-9',
      nascimento: '1990-05-17',
      endereco: 'Rua Exemplo, 100, Centro',
      telefone: '11999990000',
    });
    const linha = await tenant.run(A, (tx) =>
      tx.pessoa.findFirst({ where: { id: pessoaA } }),
    );
    const cripto = new CriptografiaService();
    expect(
      cripto.decifrar(A, linha!.cpf!, aadDe('Pessoa', 'cpf', pessoaA, A)),
    ).toBe(CPF);
    expect(() =>
      cripto.decifrar(A, linha!.cpf!, aadDe('Pessoa', 'rg', pessoaA, A)),
    ).toThrow('falha ao decifrar');
  });

  it('o app corrige o nome (PATCH de cadastro, grant de nome) mas nao muda escritorioId nem apaga pessoa', async () => {
    await tenant.run(
      A,
      (tx) =>
        tx.$executeRaw`UPDATE "Pessoa" SET "nome" = 'x' WHERE "id" = ${pessoaA}`,
    );
    await expect(
      tenant.run(
        A,
        (tx) =>
          tx.$executeRaw`UPDATE "Pessoa" SET "escritorioId" = ${B} WHERE "id" = ${pessoaA}`,
      ),
    ).rejects.toThrow(/permission denied/);
    await expect(
      tenant.run(
        A,
        (tx) => tx.$executeRaw`DELETE FROM "Pessoa" WHERE "id" = ${pessoaA}`,
      ),
    ).rejects.toThrow(/permission denied/);
  });

  it('policy tenant_isolation declara USING e WITH CHECK explicitos, com NULLIF', async () => {
    const linhas = await prisma.$queryRaw<
      { qual: string; with_check: string | null }[]
    >`SELECT qual, with_check FROM pg_policies
      WHERE policyname = 'tenant_isolation' AND tablename = 'Pessoa'`;
    expect(linhas).toHaveLength(1);
    expect(linhas[0].qual).toContain('NULLIF');
    expect(linhas[0].with_check).toBe(linhas[0].qual);
  });

  it('RLS ENABLE e FORCE na tabela Pessoa', async () => {
    const [linha] = await prisma.$queryRaw<
      { relrowsecurity: boolean; relforcerowsecurity: boolean }[]
    >`SELECT relrowsecurity, relforcerowsecurity FROM pg_class WHERE relname = 'Pessoa'`;
    expect(linha).toEqual({
      relrowsecurity: true,
      relforcerowsecurity: true,
    });
  });

  it('FK para Escritorio: escritorio inexistente e recusado', async () => {
    const fantasma = randomUUID();
    await expect(
      tenant.run(fantasma, (tx) =>
        tx.pessoa.create({
          data: { id: randomUUID(), escritorioId: fantasma, nome: 'Fantasma' },
        }),
      ),
    ).rejects.toThrow(/Pessoa_escritorioId_fkey/);
  });
});
