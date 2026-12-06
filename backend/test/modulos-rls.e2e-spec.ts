import { randomUUID } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import { PrismaService } from '../src/prisma/prisma.service';
import { TenantPrismaService } from '../src/prisma/tenant-prisma.service';
import { apagarEscritorios, comoOwner } from './acesso-owner';
import {
  criarEscritorio,
  criarUsuario,
  type UsuarioTeste,
} from './auth-fixtures';

// Serial: mexe em catalogo e em privilegios. Postgres real, papel praxis_rh_app (sujeito a RLS).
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
// na consulta seguinte, como no NULLIF do teste de armazenamento).
const prisma = new PrismaClient({
  datasources: { db: { url: comLimite1(process.env.DATABASE_URL!) } },
});
const tenant = new TenantPrismaService(prisma as unknown as PrismaService);

const sufixo = randomUUID().slice(0, 8);
let A: string;
let B: string;
let admA: UsuarioTeste;
let admB: UsuarioTeste;

beforeAll(async () => {
  A = await criarEscritorio(`RA-${sufixo}`);
  B = await criarEscritorio(`RB-${sufixo}`);
  admA = await criarUsuario(A, {
    nome: 'A',
    email: `ra-${sufixo}@teste.local`,
    papel: 'ADMIN',
  });
  admB = await criarUsuario(B, {
    nome: 'B',
    email: `rb-${sufixo}@teste.local`,
    papel: 'ADMIN',
  });
  // Linhas de A e B criadas pelo papel do app, sob o contexto de cada escritorio.
  for (const [esc, adm] of [
    [A, admA],
    [B, admB],
  ] as const) {
    await tenant.run(
      esc,
      (tx) =>
        tx.moduloEscritorio.create({
          data: { escritorioId: esc, modulo: 'PESSOAS', ativo: true },
        }),
      { usuarioId: adm.id },
    );
  }
});

afterAll(async () => {
  await apagarEscritorios([A, B]);
  await prisma.$disconnect();
});

describe('RLS de ModuloEscritorio', () => {
  it('sem contexto de tenant, SELECT devolve zero linhas (sem erro)', async () => {
    await expect(prisma.moduloEscritorio.findMany()).resolves.toEqual([]);
  });

  it('sob o contexto de A, so as linhas de A', async () => {
    const vistas = await tenant.run(A, (tx) => tx.moduloEscritorio.findMany());
    expect(vistas.map((m) => m.escritorioId)).toEqual([A]);
  });

  it('INSERT com escritorioId de outro escritorio, sob o contexto de A, e barrado (WITH CHECK)', async () => {
    await expect(
      tenant.run(A, (tx) =>
        tx.moduloEscritorio.create({
          data: { escritorioId: B, modulo: 'ADMISSAO', ativo: true },
        }),
      ),
    ).rejects.toThrow(/row-level security/);
  });

  // M-NULLIF: depois de um run a conexao tem '' no contexto; '' nao pode passar no WITH CHECK.
  it('INSERT com escritorioId vazio, sem contexto, e barrado pela RLS (NULLIF), nao pela FK', async () => {
    await tenant.run(A, (tx) => tx.moduloEscritorio.findMany());
    await expect(
      prisma.moduloEscritorio.create({
        data: { escritorioId: '', modulo: 'PESSOAS', ativo: true },
      }),
    ).rejects.toThrow(/row-level security/);
  });

  it('RLS ENABLE e FORCE na tabela', async () => {
    const [linha] = await prisma.$queryRaw<
      { relrowsecurity: boolean; relforcerowsecurity: boolean }[]
    >`SELECT relrowsecurity, relforcerowsecurity FROM pg_class
      WHERE relname = 'ModuloEscritorio'`;
    expect(linha).toEqual({ relrowsecurity: true, relforcerowsecurity: true });
  });

  it('policy tenant_isolation e FOR ALL, com USING e WITH CHECK usando NULLIF', async () => {
    const [p] = await prisma.$queryRaw<
      { cmd: string; qual: string | null; with_check: string | null }[]
    >`SELECT cmd, qual, with_check FROM pg_policies
      WHERE tablename = 'ModuloEscritorio' AND policyname = 'tenant_isolation'`;
    expect(p.cmd).toBe('ALL');
    expect(p.qual).toContain('NULLIF');
    expect(p.with_check).not.toBeNull();
    expect(p.with_check).toContain('NULLIF');
  });

  it('chave primaria e (escritorioId, modulo), nao so escritorioId', async () => {
    const [pk] = await prisma.$queryRaw<{ colunas: string[] }[]>`
      SELECT array_agg(a.attname ORDER BY array_position(c.conkey, a.attnum)) AS colunas
      FROM pg_constraint c
      JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY(c.conkey)
      WHERE c.conrelid = '"ModuloEscritorio"'::regclass AND c.contype = 'p'`;
    expect(pk.colunas).toEqual(['escritorioId', 'modulo']);
  });
});

describe('integridade da tabela ModuloEscritorio', () => {
  it('FK para Escritorio: linha de escritorio inexistente e recusada (mesmo com o contexto dele)', async () => {
    const fantasma = randomUUID();
    await expect(
      tenant.run(
        fantasma,
        (tx) =>
          tx.$executeRaw`INSERT INTO "ModuloEscritorio" ("escritorioId", "modulo", "ativo")
          VALUES (${fantasma}, 'PESSOAS', true)`,
      ),
    ).rejects.toThrow(/ModuloEscritorio_escritorioId_fkey/);
  });

  it('FK usa ON DELETE RESTRICT (catalogo): apagar escritorio nunca apaga modulos em cascata', async () => {
    const [fk] = await prisma.$queryRaw<{ deltype: string }[]>`
      SELECT confdeltype::text AS deltype FROM pg_constraint
      WHERE conrelid = '"ModuloEscritorio"'::regclass AND contype = 'f'`;
    expect(fk.deltype).toBe('r');
  });

  it('modulo gravado sem informar ativo nasce DESLIGADO (default false)', async () => {
    const [col] = await prisma.$queryRaw<{ padrao: string | null }[]>`
      SELECT column_default AS padrao FROM information_schema.columns
      WHERE table_name = 'ModuloEscritorio' AND column_name = 'ativo'`;
    expect(col.padrao).toBe('false');
  });
});

describe('privilegios do praxis_rh_app em ModuloEscritorio', () => {
  it('SELECT e INSERT sim; DELETE, TRUNCATE e UPDATE de tabela inteira nao', async () => {
    const [g] = await prisma.$queryRaw<
      {
        sel: boolean;
        ins: boolean;
        del: boolean;
        trunc: boolean;
        upd: boolean;
      }[]
    >`SELECT
        has_table_privilege('praxis_rh_app', '"ModuloEscritorio"', 'SELECT') AS sel,
        has_table_privilege('praxis_rh_app', '"ModuloEscritorio"', 'INSERT') AS ins,
        has_table_privilege('praxis_rh_app', '"ModuloEscritorio"', 'DELETE') AS del,
        has_table_privilege('praxis_rh_app', '"ModuloEscritorio"', 'TRUNCATE') AS trunc,
        has_table_privilege('praxis_rh_app', '"ModuloEscritorio"', 'UPDATE') AS upd`;
    expect(g).toEqual({
      sel: true,
      ins: true,
      del: false,
      trunc: false,
      upd: false,
    });
  });

  it('UPDATE so na coluna ativo', async () => {
    const colunas = await prisma.$queryRaw<{ attname: string }[]>`
      SELECT a.attname FROM pg_attribute a
      WHERE a.attrelid = '"ModuloEscritorio"'::regclass AND a.attnum > 0 AND NOT a.attisdropped
        AND has_column_privilege('praxis_rh_app', a.attrelid, a.attnum, 'UPDATE')
      ORDER BY a.attname`;
    expect(colunas.map((c) => c.attname)).toEqual(['ativo']);
  });

  it('app nao faz DELETE, mesmo sob o contexto do proprio escritorio', async () => {
    await expect(
      tenant.run(
        A,
        (tx) =>
          tx.$executeRaw`DELETE FROM "ModuloEscritorio" WHERE "escritorioId" = ${A}`,
      ),
    ).rejects.toThrow(/permission denied/);
    const restam = await tenant.run(A, (tx) => tx.moduloEscritorio.count());
    expect(restam).toBe(1);
  });

  it('app nao altera modulo nem escritorioId (so ativo)', async () => {
    await expect(
      tenant.run(
        A,
        (tx) =>
          tx.$executeRaw`UPDATE "ModuloEscritorio" SET "modulo" = 'ADMISSAO' WHERE "escritorioId" = ${A}`,
      ),
    ).rejects.toThrow(/permission denied/);
    await expect(
      tenant.run(
        A,
        (tx) =>
          tx.$executeRaw`UPDATE "ModuloEscritorio" SET "escritorioId" = ${B} WHERE "escritorioId" = ${A}`,
      ),
    ).rejects.toThrow(/permission denied/);
  });

  it('CHECK de modulo: o banco recusa valor fora de MODULOS, mesmo com INSERT do app', async () => {
    await expect(
      tenant.run(
        A,
        (tx) =>
          tx.$executeRaw`INSERT INTO "ModuloEscritorio" ("escritorioId", "modulo", "ativo")
          VALUES (${A}, 'FINANCEIRO', true)`,
      ),
    ).rejects.toThrow(/ModuloEscritorio_modulo_check/);
  });
});

describe('dono apaga para limpeza (so o dono)', () => {
  it('o dono consegue apagar, sob o contexto (limpeza de teste)', async () => {
    const apagadas = await comoOwner(
      (tx) => tx.moduloEscritorio.deleteMany({ where: { escritorioId: B } }),
      B,
    );
    expect(apagadas.count).toBe(1);
  });
});
