import { randomUUID } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import { PrismaService } from '../src/prisma/prisma.service';
import { TenantPrismaService } from '../src/prisma/tenant-prisma.service';
import { apagarEscritorios } from './acesso-owner';

// Integracao com Postgres real: sem DATABASE_URL_OWNER falha alto, nunca pula.
if (!process.env.DATABASE_URL_OWNER) {
  throw new Error(
    'DATABASE_URL_OWNER ausente: teste de RLS do armazenamento exige o papel praxis_rh_owner (ver backend/.env.example)',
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

const A = randomUUID();
const B = randomUUID();
let arquivoA: string;

beforeAll(async () => {
  await tenant.run(A, (tx) =>
    tx.escritorio.create({
      data: { id: A, nome: `ARM-RLS-A-${A.slice(0, 8)}` },
    }),
  );
  await tenant.run(B, (tx) =>
    tx.escritorio.create({
      data: { id: B, nome: `ARM-RLS-B-${B.slice(0, 8)}` },
    }),
  );
  const linha = await tenant.run(A, (tx) =>
    tx.arquivo.create({
      data: {
        id: randomUUID(),
        escritorioId: A,
        conteudoCifrado: Buffer.from('v1.k1.dummy'),
      },
    }),
  );
  arquivoA = linha.id;
});

afterAll(async () => {
  await apagarEscritorios([A, B]);
  await app.$disconnect();
});

describe('RLS do Arquivo', () => {
  it('sem contexto de tenant, SELECT em Arquivo devolve zero linhas', async () => {
    // Antes, uma transacao no mesmo pool deixa '' na conexao. Sem contexto novo, zero linhas.
    await tenant.run(A, (tx) => tx.arquivo.findMany());
    expect(await app.arquivo.findMany()).toEqual([]);
  });

  // Defesa dupla: aqui o WHERE NAO filtra por escritorio, so o RLS segura. Se a policy de leitura
  // ou de DELETE falhar, o codigo (que tambem filtra) mascararia o vazamento nos testes de ler/apagar.
  it('sob contexto de B, o RLS sozinho esconde e protege a linha de A (SELECT e DELETE sem filtro de escritório)', async () => {
    await expect(
      tenant.run(B, (tx) => tx.arquivo.findMany({ where: { id: arquivoA } })),
    ).resolves.toEqual([]);
    await expect(
      tenant.run(B, (tx) => tx.arquivo.deleteMany({ where: { id: arquivoA } })),
    ).resolves.toEqual({ count: 0 });
    await expect(
      tenant.run(A, (tx) => tx.arquivo.findMany({ where: { id: arquivoA } })),
    ).resolves.toHaveLength(1);
  });

  it('praxis_rh_app não faz UPDATE em Arquivo', async () => {
    await expect(
      tenant.run(A, (tx) =>
        tx.arquivo.updateMany({
          where: { id: arquivoA },
          data: { criadoEm: new Date() },
        }),
      ),
    ).rejects.toThrow(/permission denied/);
  });

  // M6: INSERT com escritorioId de outro escritorio sob o contexto A.
  it('INSERT de Arquivo com escritorioId de B sob contexto A é barrado (WITH CHECK)', async () => {
    await expect(
      tenant.run(A, (tx) =>
        tx.arquivo.createMany({
          data: [
            {
              id: randomUUID(),
              escritorioId: B,
              conteudoCifrado: Buffer.from('v1.k1.x'),
            },
          ],
        }),
      ),
    ).rejects.toThrow(/row-level security/);
  });

  // M8 (NULLIF): depois de um run, a conexao tem '' no contexto. '' nao pode passar no WITH CHECK.
  it('INSERT com escritorioId vazio, sem contexto, é barrado (NULLIF)', async () => {
    await tenant.run(A, (tx) => tx.arquivo.findMany());
    await expect(
      app.arquivo.createMany({
        data: [
          {
            id: randomUUID(),
            escritorioId: '',
            conteudoCifrado: Buffer.from('x'),
          },
        ],
      }),
    ).rejects.toThrow(/row-level security/);
  });

  // M7: FORCE removido.
  it('ENABLE e FORCE ativos em Arquivo (consulta a pg_class)', async () => {
    const [linha] = await app.$queryRaw<
      { relrowsecurity: boolean; relforcerowsecurity: boolean }[]
    >`SELECT relrowsecurity, relforcerowsecurity FROM pg_class
      WHERE relname = 'Arquivo' AND relkind = 'r'`;
    expect(linha).toEqual({ relrowsecurity: true, relforcerowsecurity: true });
  });

  // M8: policy sem WITH CHECK ou sem NULLIF.
  it('policy tenant_isolation de Arquivo é FOR ALL, com USING e WITH CHECK usando NULLIF', async () => {
    const [p] = await app.$queryRaw<
      { cmd: string; qual: string | null; with_check: string | null }[]
    >`SELECT cmd, qual, with_check FROM pg_policies
      WHERE tablename = 'Arquivo' AND policyname = 'tenant_isolation'`;
    expect(p).toBeDefined();
    expect(p.cmd).toBe('ALL');
    expect(p.qual).toContain('NULLIF');
    expect(p.with_check).not.toBeNull();
    expect(p.with_check).toContain('NULLIF');
  });

  // M9: UPDATE concedido ao app. Confere o privilegio direto, alem do teste de comportamento.
  it('grants de praxis_rh_app em Arquivo: SELECT, INSERT e DELETE sim; UPDATE não', async () => {
    const [g] = await app.$queryRaw<
      { sel: boolean; ins: boolean; del: boolean; upd: boolean }[]
    >`SELECT
        has_table_privilege('praxis_rh_app', ${'"Arquivo"'}, 'SELECT') AS sel,
        has_table_privilege('praxis_rh_app', ${'"Arquivo"'}, 'INSERT') AS ins,
        has_table_privilege('praxis_rh_app', ${'"Arquivo"'}, 'DELETE') AS del,
        has_table_privilege('praxis_rh_app', ${'"Arquivo"'}, 'UPDATE') AS upd`;
    expect(g).toEqual({ sel: true, ins: true, del: true, upd: false });
  });
});
