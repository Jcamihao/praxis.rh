import { randomUUID } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import { PrismaService } from '../src/prisma/prisma.service';
import { TenantPrismaService } from '../src/prisma/tenant-prisma.service';
import { apagarEscritorios } from './acesso-owner';
import { criarEscritorio } from './auth-fixtures';

// Serial: confere catalogo (pg_class, FKs, CHECKs). Postgres real, papel praxis_rh_app (sujeito a RLS).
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

const sufixo = randomUUID().slice(0, 8);
const CNPJ = '11222333000181';
let A: string;
let B: string;
let empresaA: string;
let empresaB: string;
let empresaASemModelo: string;
let modeloA: string;

beforeAll(async () => {
  A = await criarEscritorio(`EA-${sufixo}`);
  B = await criarEscritorio(`EB-${sufixo}`);
  // Linhas criadas pelo papel do app, sob o contexto de cada escritorio.
  empresaA = (
    await tenant.run(A, (tx) =>
      tx.empresaCliente.create({
        data: { escritorioId: A, nome: 'Empresa A', cnpj: CNPJ },
        select: { id: true },
      }),
    )
  ).id;
  empresaB = (
    await tenant.run(B, (tx) =>
      tx.empresaCliente.create({
        data: { escritorioId: B, nome: 'Empresa B', cnpj: CNPJ },
        select: { id: true },
      }),
    )
  ).id;
  empresaASemModelo = (
    await tenant.run(A, (tx) =>
      tx.empresaCliente.create({
        data: { escritorioId: A, nome: 'Sem modelo', cnpj: '60701190000104' },
        select: { id: true },
      }),
    )
  ).id;
  modeloA = (
    await tenant.run(A, (tx) =>
      tx.modeloDocumentos.create({
        data: { escritorioId: A, empresaClienteId: empresaA },
        select: { id: true },
      }),
    )
  ).id;
  await tenant.run(A, (tx) =>
    tx.itemModelo.create({
      data: {
        escritorioId: A,
        modeloId: modeloA,
        tipo: 'CPF',
        obrigatorio: true,
        ordem: 0,
      },
    }),
  );
});

afterAll(async () => {
  await apagarEscritorios([A, B]);
  await prisma.$disconnect();
});

describe('RLS de EmpresaCliente, ModeloDocumentos e ItemModelo', () => {
  it('sem contexto de tenant, SELECT das tres tabelas devolve zero linhas (sem erro)', async () => {
    await expect(prisma.empresaCliente.findMany()).resolves.toEqual([]);
    await expect(prisma.modeloDocumentos.findMany()).resolves.toEqual([]);
    await expect(prisma.itemModelo.findMany()).resolves.toEqual([]);
  });

  it('sob o contexto de A, so as linhas de A', async () => {
    const vistas = await tenant.run(A, (tx) => tx.empresaCliente.findMany());
    expect(vistas.map((e) => e.id).sort()).toEqual(
      [empresaA, empresaASemModelo].sort(),
    );
  });

  it('sob o contexto de A, empresa de B nao aparece (id existe, mas e de outro escritorio)', async () => {
    const achada = await tenant.run(A, (tx) =>
      tx.empresaCliente.findFirst({ where: { id: empresaB } }),
    );
    expect(achada).toBeNull();
  });

  it('INSERT de empresa com escritorioId de B, sob o contexto de A, e barrado (WITH CHECK; createMany nao usa RETURNING, que mascararia o WITH CHECK pelo USING)', async () => {
    await expect(
      tenant.run(A, (tx) =>
        tx.empresaCliente.createMany({
          data: [{ escritorioId: B, nome: 'Intrusa', cnpj: '11444777000161' }],
        }),
      ),
    ).rejects.toThrow(/row-level security/);
  });

  it('INSERT com escritorioId vazio, sem contexto, e barrado pela RLS (NULLIF), nao pela FK', async () => {
    await tenant.run(A, (tx) => tx.empresaCliente.findMany());
    await expect(
      prisma.empresaCliente.create({
        data: { escritorioId: '', nome: 'Sem dono', cnpj: '11444777000161' },
      }),
    ).rejects.toThrow(/row-level security/);
  });

  it('modelo e item de A nao aparecem sob o contexto de B (e aparecem sob A)', async () => {
    expect(await tenant.run(B, (tx) => tx.modeloDocumentos.findMany())).toEqual(
      [],
    );
    expect(await tenant.run(B, (tx) => tx.itemModelo.findMany())).toEqual([]);
    const modelosA = await tenant.run(A, (tx) =>
      tx.modeloDocumentos.findMany(),
    );
    expect(modelosA.map((m) => m.id)).toEqual([modeloA]);
    const itensA = await tenant.run(A, (tx) => tx.itemModelo.findMany());
    expect(itensA.map((i) => i.tipo)).toEqual(['CPF']);
  });

  it('INSERT de modelo e de item com escritorioId de B, sob o contexto de A, e barrado (WITH CHECK)', async () => {
    await expect(
      tenant.run(A, (tx) =>
        tx.modeloDocumentos.createMany({
          data: [{ escritorioId: B, empresaClienteId: empresaASemModelo }],
        }),
      ),
    ).rejects.toThrow(/row-level security/);
    await expect(
      tenant.run(A, (tx) =>
        tx.itemModelo.createMany({
          data: [
            {
              escritorioId: B,
              modeloId: modeloA,
              tipo: 'RG_CNH',
              obrigatorio: true,
              ordem: 5,
            },
          ],
        }),
      ),
    ).rejects.toThrow(/row-level security/);
  });

  it('policy tenant_isolation declara USING e WITH CHECK explicitos, com NULLIF', async () => {
    const linhas = await prisma.$queryRaw<
      { tablename: string; qual: string; with_check: string | null }[]
    >`SELECT tablename, qual, with_check FROM pg_policies
      WHERE policyname = 'tenant_isolation'
        AND tablename IN ('EmpresaCliente', 'ModeloDocumentos', 'ItemModelo')
      ORDER BY tablename`;
    expect(linhas.map((l) => l.tablename)).toEqual([
      'EmpresaCliente',
      'ItemModelo',
      'ModeloDocumentos',
    ]);
    for (const linha of linhas) {
      expect(linha.qual).toContain('NULLIF');
      expect(linha.with_check).toBe(linha.qual);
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
      WHERE relname IN ('EmpresaCliente', 'ModeloDocumentos', 'ItemModelo')
      ORDER BY relname`;
    expect(linhas).toEqual([
      {
        relname: 'EmpresaCliente',
        relrowsecurity: true,
        relforcerowsecurity: true,
      },
      {
        relname: 'ItemModelo',
        relrowsecurity: true,
        relforcerowsecurity: true,
      },
      {
        relname: 'ModeloDocumentos',
        relrowsecurity: true,
        relforcerowsecurity: true,
      },
    ]);
  });
});

describe('integridade das tabelas de empresa e modelo', () => {
  it('FK composta: ItemModelo com escritorioId de B apontando para modelo de A e recusado (contexto de B)', async () => {
    await expect(
      tenant.run(B, (tx) =>
        tx.itemModelo.create({
          data: {
            escritorioId: B,
            modeloId: modeloA,
            tipo: 'RG_CNH',
            obrigatorio: true,
            ordem: 0,
          },
        }),
      ),
    ).rejects.toThrow(/ItemModelo_modeloId_escritorioId_fkey/);
  });

  it('FK composta: ModeloDocumentos de B apontando para empresa de A e recusado (contexto de B)', async () => {
    await expect(
      tenant.run(B, (tx) =>
        tx.modeloDocumentos.create({
          data: { escritorioId: B, empresaClienteId: empresaASemModelo },
        }),
      ),
    ).rejects.toThrow(/ModeloDocumentos_empresaClienteId_escritorioId_fkey/);
  });

  it('CNPJ unico por escritorio: repetido em A e recusado', async () => {
    await expect(
      tenant.run(A, (tx) =>
        tx.empresaCliente.create({
          data: { escritorioId: A, nome: 'Repetida', cnpj: CNPJ },
        }),
      ),
    ).rejects.toMatchObject({ code: 'P2002' });
  });

  it('CHECK recusa CNPJ com letras e tipo fora do padrao', async () => {
    await expect(
      tenant.run(A, (tx) =>
        tx.empresaCliente.create({
          data: { escritorioId: A, nome: 'Letras', cnpj: '1122233300018A' },
        }),
      ),
    ).rejects.toThrow(/EmpresaCliente_cnpj_check/);
    await expect(
      tenant.run(A, (tx) =>
        tx.itemModelo.create({
          data: {
            escritorioId: A,
            modeloId: modeloA,
            tipo: 'cpf',
            obrigatorio: true,
            ordem: 1,
          },
        }),
      ),
    ).rejects.toThrow(/ItemModelo_tipo_check/);
  });

  it('FK para Escritorio: escritorio inexistente e recusado', async () => {
    const fantasma = randomUUID();
    await expect(
      tenant.run(fantasma, (tx) =>
        tx.empresaCliente.create({
          data: { escritorioId: fantasma, nome: 'Fantasma', cnpj: CNPJ },
        }),
      ),
    ).rejects.toThrow(/EmpresaCliente_escritorioId_fkey/);
  });
});
