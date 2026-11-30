import { createHash, randomUUID } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import { PrismaService } from '../src/prisma/prisma.service';
import { TenantPrismaService } from '../src/prisma/tenant-prisma.service';
import { apagarEscritorios } from './acesso-owner';

// Integracao com Postgres real: sem DATABASE_URL_OWNER falha alto, nunca pula.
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

// connection_limit=1: toda consulta reusa a MESMA conexao (prova vazamento de contexto).
const app = new PrismaClient({
  datasources: { db: { url: comLimite1(process.env.DATABASE_URL!) } },
});
const tenant = new TenantPrismaService(app as unknown as PrismaService);
const sha = (t: string) => createHash('sha256').update(t).digest('hex');

const sufixo = randomUUID().slice(0, 8);
const A = randomUUID();
const B = randomUUID();
const UA = randomUUID();
const UB = randomUUID();
const HASH_A1 = sha(`a1-${sufixo}`);
const HASH_A2 = sha(`a2-${sufixo}`);
const HASH_B1 = sha(`b1-${sufixo}`);

const expira = () => new Date(Date.now() + 3600_000);

beforeAll(async () => {
  await tenant.run(A, async (tx) => {
    await tx.escritorio.create({ data: { id: A, nome: `SA-${sufixo}` } });
    await tx.usuario.create({
      data: {
        id: UA,
        escritorioId: A,
        nome: 'A',
        email: `a-${sufixo}@teste.local`,
        senhaHash: 'x',
      },
    });
  });
  await tenant.run(B, async (tx) => {
    await tx.escritorio.create({ data: { id: B, nome: `SB-${sufixo}` } });
    await tx.usuario.create({
      data: {
        id: UB,
        escritorioId: B,
        nome: 'B',
        email: `b-${sufixo}@teste.local`,
        senhaHash: 'x',
      },
    });
  });
  // Duas sessoes do A (familias diferentes) e uma do B. Criadas pelo papel do app, sob o contexto.
  for (const [escritorio, usuario, hash] of [
    [A, UA, HASH_A1],
    [A, UA, HASH_A2],
    [B, UB, HASH_B1],
  ] as const) {
    await tenant.run(escritorio, (tx) =>
      tx.sessao.create({
        data: {
          escritorioId: escritorio,
          usuarioId: usuario,
          familia: randomUUID(),
          hashRefresh: hash,
          expiraEm: expira(),
        },
      }),
    );
  }
});

afterAll(async () => {
  await apagarEscritorios([A, B]);
  await app.$disconnect();
});

describe('RLS de Sessao', () => {
  it('sem contexto de tenant, SELECT em Sessao devolve zero linhas', async () => {
    expect(await app.sessao.findMany()).toEqual([]);
  });

  it('escritorio B nao ve as sessoes do A', async () => {
    const vistas = await tenant.run(B, (tx) => tx.sessao.findMany());
    expect(vistas.map((s) => s.hashRefresh)).toEqual([HASH_B1]);
    const doA = await tenant.run(A, (tx) => tx.sessao.findMany());
    expect(doA.map((s) => s.hashRefresh).sort()).toEqual(
      [HASH_A1, HASH_A2].sort(),
    );
  });

  it('runRefresh so enxerga a linha do hash (sem assumir dono)', async () => {
    const vistas = await tenant.runRefresh(HASH_A1, (tx) =>
      tx.sessao.findMany(),
    );
    expect(vistas.map((s) => s.hashRefresh)).toEqual([HASH_A1]);
    const nenhuma = await tenant.runRefresh(sha('nao-existe'), (tx) =>
      tx.sessao.findMany(),
    );
    expect(nenhuma).toEqual([]);
  });

  it('WITH CHECK: sob o contexto A, inserir sessao com escritorioId do B e barrado', async () => {
    await expect(
      tenant.run(A, (tx) =>
        tx.sessao.createMany({
          data: [
            {
              escritorioId: B,
              usuarioId: UB,
              familia: randomUUID(),
              hashRefresh: sha(`intruso-${sufixo}`),
              expiraEm: expira(),
            },
          ],
        }),
      ),
    ).rejects.toThrow(/row-level security/);
  });

  it('FK composta (usuarioId, escritorioId): escritorio do contexto certo, usuario de outro escritorio e barrado', async () => {
    await expect(
      tenant.run(B, (tx) =>
        tx.sessao.createMany({
          data: [
            {
              escritorioId: B,
              usuarioId: UA,
              familia: randomUUID(),
              hashRefresh: sha(`fk-${sufixo}`),
              expiraEm: expira(),
            },
          ],
        }),
      ),
    ).rejects.toThrow(/foreign key/i);
  });

  it('CHECK do hash: refresh cru (nao hex de 64) nao cabe na coluna', async () => {
    await expect(
      tenant.run(A, (tx) =>
        tx.sessao.createMany({
          data: [
            {
              escritorioId: A,
              usuarioId: UA,
              familia: randomUUID(),
              hashRefresh: 'A'.repeat(43),
              expiraEm: expira(),
            },
          ],
        }),
      ),
    ).rejects.toThrow(/check/i);
  });

  it('praxis_rh_app nao faz DELETE em Sessao', async () => {
    await expect(
      tenant.run(A, (tx) =>
        tx.sessao.deleteMany({ where: { escritorioId: A } }),
      ),
    ).rejects.toThrow(/permission denied/);
  });

  it('grants: UPDATE so em usadoEm e revogadaEm; sem DELETE na tabela', async () => {
    const [g] = await app.$queryRaw<
      {
        del: boolean;
        upd: boolean;
        upd_usado: boolean;
        upd_revogada: boolean;
        upd_hash: boolean;
        upd_expira: boolean;
      }[]
    >`SELECT
        has_table_privilege('praxis_rh_app', '"Sessao"', 'DELETE') AS del,
        has_table_privilege('praxis_rh_app', '"Sessao"', 'UPDATE') AS upd,
        has_column_privilege('praxis_rh_app', '"Sessao"', 'usadoEm', 'UPDATE') AS upd_usado,
        has_column_privilege('praxis_rh_app', '"Sessao"', 'revogadaEm', 'UPDATE') AS upd_revogada,
        has_column_privilege('praxis_rh_app', '"Sessao"', 'hashRefresh', 'UPDATE') AS upd_hash,
        has_column_privilege('praxis_rh_app', '"Sessao"', 'expiraEm', 'UPDATE') AS upd_expira`;
    expect(g).toEqual({
      del: false,
      upd: false,
      upd_usado: true,
      upd_revogada: true,
      upd_hash: false,
      upd_expira: false,
    });
  });

  it('ENABLE e FORCE ativos em Sessao (consulta a pg_class)', async () => {
    const [linha] = await app.$queryRaw<
      { relrowsecurity: boolean; relforcerowsecurity: boolean }[]
    >`SELECT relrowsecurity, relforcerowsecurity FROM pg_class
      WHERE relname = 'Sessao' AND relkind = 'r'`;
    expect(linha).toEqual({ relrowsecurity: true, relforcerowsecurity: true });
  });

  it('tenant_isolation de Sessao: FOR ALL, USING e WITH CHECK com NULLIF', async () => {
    const [p] = await app.$queryRaw<
      { cmd: string; qual: string | null; with_check: string | null }[]
    >`SELECT cmd, qual, with_check FROM pg_policies
      WHERE tablename = 'Sessao' AND policyname = 'tenant_isolation'`;
    expect(p.cmd).toBe('ALL');
    expect(p.qual).toContain('NULLIF');
    expect(p.with_check).toContain('NULLIF');
  });

  it('sessao_por_hash: so SELECT, filtrada pelo hash do contexto com NULLIF', async () => {
    const [p] = await app.$queryRaw<
      { cmd: string; qual: string | null }[]
    >`SELECT cmd, qual FROM pg_policies
      WHERE tablename = 'Sessao' AND policyname = 'sessao_por_hash'`;
    expect(p.cmd).toBe('SELECT');
    expect(p.qual).toContain('hashRefresh');
    expect(p.qual).toContain('NULLIF');
  });
});
