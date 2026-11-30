import { createHash, randomUUID } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import { PrismaService } from '../src/prisma/prisma.service';
import { TenantPrismaService } from '../src/prisma/tenant-prisma.service';
import { apagarEscritorios, comoOwner } from './acesso-owner';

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
const UA2 = randomUUID();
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

  it('runRefresh sem dono nao altera nem trava linha: UPDATE afeta 0 linhas e FOR UPDATE nao ve nada', async () => {
    const r = await tenant.runRefresh(HASH_A1, async (tx) => ({
      upd: await tx.sessao.updateMany({
        where: { hashRefresh: HASH_A1 },
        data: { revogadaEm: new Date() },
      }),
      travadas: await tx.$queryRaw<
        { id: string }[]
      >`SELECT "id" FROM "Sessao" WHERE "hashRefresh" = ${HASH_A1} FOR UPDATE`,
    }));
    expect(r.upd.count).toBe(0);
    expect(r.travadas).toEqual([]);
    const intacta = await tenant.run(A, (tx) =>
      tx.sessao.findMany({ where: { hashRefresh: HASH_A1 } }),
    );
    expect(intacta[0].revogadaEm).toBeNull();
  });

  it('runRefresh sem dono nao insere sessao (nem no escritorio da linha achada)', async () => {
    await expect(
      tenant.runRefresh(HASH_A1, (tx) =>
        tx.sessao.createMany({
          data: [
            {
              escritorioId: A,
              usuarioId: UA,
              familia: randomUUID(),
              hashRefresh: sha(`sem-dono-${sufixo}`),
              expiraEm: expira(),
            },
          ],
        }),
      ),
    ).rejects.toThrow(/row-level security/);
  });

  it('hashRefresh e UNICO: repetir o hash de outra linha e barrado', async () => {
    await expect(
      tenant.run(A, (tx) =>
        tx.sessao.createMany({
          data: [
            {
              escritorioId: A,
              usuarioId: UA,
              familia: randomUUID(),
              hashRefresh: HASH_A1,
              expiraEm: expira(),
            },
          ],
        }),
      ),
    ).rejects.toThrow(/unique/i);
  });

  it('praxis_rh_app: UPDATE so em usadoEm e revogadaEm, em TODAS as colunas; sem TRUNCATE/REFERENCES/TRIGGER; sem BYPASSRLS nem superuser', async () => {
    const colunas = await app.$queryRaw<
      { attname: string }[]
    >`SELECT a.attname FROM pg_attribute a
      WHERE a.attrelid = '"Sessao"'::regclass AND a.attnum > 0 AND NOT a.attisdropped
        AND has_column_privilege('praxis_rh_app', a.attrelid, a.attnum, 'UPDATE')
      ORDER BY a.attname`;
    expect(colunas.map((c) => c.attname)).toEqual(['revogadaEm', 'usadoEm']);
    const [p] = await app.$queryRaw<
      {
        trunc: boolean;
        ref: boolean;
        trg: boolean;
        bypass: boolean;
        super: boolean;
      }[]
    >`SELECT
        has_table_privilege('praxis_rh_app', '"Sessao"', 'TRUNCATE') AS trunc,
        has_table_privilege('praxis_rh_app', '"Sessao"', 'REFERENCES') AS ref,
        has_table_privilege('praxis_rh_app', '"Sessao"', 'TRIGGER') AS trg,
        (SELECT rolbypassrls FROM pg_roles WHERE rolname = 'praxis_rh_app') AS bypass,
        (SELECT rolsuper FROM pg_roles WHERE rolname = 'praxis_rh_app') AS super`;
    expect(p).toEqual({
      trunc: false,
      ref: false,
      trg: false,
      bypass: false,
      super: false,
    });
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

  // ---- Barreira de imutabilidade (trigger sessao_barreira + INSERT ativo) ----

  // Linha nova do A, criada pelo app (sob o contexto), com hash unico.
  async function novaSessaoA(): Promise<string> {
    const id = randomUUID();
    await tenant.run(A, (tx) =>
      tx.sessao.create({
        data: {
          id,
          escritorioId: A,
          usuarioId: UA,
          familia: randomUUID(),
          hashRefresh: sha(`bar-${id}`),
          expiraEm: expira(),
        },
      }),
    );
    return id;
  }
  const atualizaApp = (id: string, data: Record<string, unknown>) =>
    tenant.run(A, (tx) => tx.sessao.updateMany({ where: { id }, data }));

  it('app nao volta revogadaEm a NULL (revogacao e final)', async () => {
    const id = await novaSessaoA();
    await atualizaApp(id, { revogadaEm: new Date() });
    await expect(atualizaApp(id, { revogadaEm: null })).rejects.toThrow(
      /UPDATE barrado/,
    );
  });

  it('app nao volta usadoEm a NULL (refresh usado nao volta a valer)', async () => {
    const id = await novaSessaoA();
    await atualizaApp(id, { usadoEm: new Date() });
    await expect(atualizaApp(id, { usadoEm: null })).rejects.toThrow(
      /UPDATE barrado/,
    );
  });

  it('app nao muda revogadaEm ja gravado (de um valor para outro)', async () => {
    const id = await novaSessaoA();
    const primeiro = new Date(Date.now() - 60_000);
    await atualizaApp(id, { revogadaEm: primeiro });
    await expect(atualizaApp(id, { revogadaEm: new Date() })).rejects.toThrow(
      /UPDATE barrado/,
    );
  });

  it('app nao muda usadoEm ja gravado (de um valor para outro)', async () => {
    const id = await novaSessaoA();
    await atualizaApp(id, { usadoEm: new Date(Date.now() - 60_000) });
    await expect(atualizaApp(id, { usadoEm: new Date() })).rejects.toThrow(
      /UPDATE barrado/,
    );
  });

  it('revogar de NULL para um valor continua funcionando (1 linha)', async () => {
    const id = await novaSessaoA();
    const r = await atualizaApp(id, { revogadaEm: new Date() });
    expect(r.count).toBe(1);
    const [linha] = await tenant.run(A, (tx) =>
      tx.sessao.findMany({ where: { id } }),
    );
    expect(linha.revogadaEm).toBeInstanceOf(Date);
  });

  it('dono nao altera id, hashRefresh, familia, expiraEm nem criadoEm (identidade e prazo)', async () => {
    const id = await novaSessaoA();
    for (const data of [
      { id: randomUUID() },
      { hashRefresh: sha(`troca-${id}`) },
      { familia: randomUUID() },
      { expiraEm: new Date(Date.now() + 999_000) },
      { criadoEm: new Date(0) },
    ]) {
      await expect(
        comoOwner((tx) => tx.sessao.update({ where: { id }, data }), A),
      ).rejects.toThrow(/UPDATE barrado/);
    }
  });

  it('app nao muda usuarioId (mesmo escritorio, outro usuario) nem escritorioId', async () => {
    const id = await novaSessaoA();
    await expect(
      comoOwner(
        (tx) => tx.sessao.update({ where: { id }, data: { usuarioId: UA2 } }),
        A,
      ),
    ).rejects.toThrow(/UPDATE barrado/);
    // escritorioId pelo dono (o app nem tem grant nessa coluna): a trigger barra antes do RLS.
    await expect(
      comoOwner(
        (tx) => tx.sessao.update({ where: { id }, data: { escritorioId: B } }),
        A,
      ),
    ).rejects.toThrow(/UPDATE barrado/);
  });

  it('INSERT ja revogado e barrado (so nasce ativa)', async () => {
    await expect(
      tenant.run(A, (tx) =>
        tx.sessao.createMany({
          data: [
            {
              escritorioId: A,
              usuarioId: UA,
              familia: randomUUID(),
              hashRefresh: sha(`rev-${randomUUID()}`),
              expiraEm: expira(),
              revogadaEm: new Date(),
            },
          ],
        }),
      ),
    ).rejects.toThrow(/row-level security/);
  });

  it('INSERT ja usado e barrado (so nasce ativa)', async () => {
    await expect(
      tenant.run(A, (tx) =>
        tx.sessao.createMany({
          data: [
            {
              escritorioId: A,
              usuarioId: UA,
              familia: randomUUID(),
              hashRefresh: sha(`usd-${randomUUID()}`),
              expiraEm: expira(),
              usadoEm: new Date(),
            },
          ],
        }),
      ),
    ).rejects.toThrow(/row-level security/);
  });

  it('trigger sessao_barreira existe e esta habilitado (pg_trigger)', async () => {
    const [t] = await app.$queryRaw<{ tgenabled: string }[]>`
      SELECT tgenabled FROM pg_trigger
      WHERE tgname = 'sessao_barreira' AND tgrelid = '"Sessao"'::regclass AND NOT tgisinternal`;
    expect(t).toBeDefined();
    expect(t.tgenabled).toBe('O');
  });

  it('bypass nao existe para o app: flag app.limpeza_de_teste nao libera UPDATE', async () => {
    const id = await novaSessaoA();
    await atualizaApp(id, { revogadaEm: new Date() });
    await expect(
      tenant.run(A, async (tx) => {
        await tx.$queryRaw`SELECT set_config('app.limpeza_de_teste', '1', true)`;
        return tx.sessao.updateMany({
          where: { id },
          data: { revogadaEm: null },
        });
      }),
    ).rejects.toThrow(/UPDATE barrado/);
  });
});
