import { randomUUID } from 'node:crypto';
import { apagarEscritorios } from './acesso-owner';
import { criarEscritorio, criarUsuario, prisma, tenant } from './auth-fixtures';

// RLS e grants da tabela Lembrete, como praxis_rh_app (DATABASE_URL). Sem contexto nao ve nada,
// nao grava linha de outro escritorio, e a FK composta barra admissao ou usuario de outro escritorio.
const sufixo = randomUUID().slice(0, 8);
let A: string;
let B: string;
let UA: string;
let UB: string;
let admissaoB: string;

beforeAll(async () => {
  A = await criarEscritorio(`RA-${sufixo}`);
  B = await criarEscritorio(`RB-${sufixo}`);
  UA = (
    await criarUsuario(A, { nome: 'U A', email: `ua-r-${sufixo}@teste.local` })
  ).id;
  UB = (
    await criarUsuario(B, { nome: 'U B', email: `ub-r-${sufixo}@teste.local` })
  ).id;
  admissaoB = randomUUID();
  const empresaB = randomUUID();
  const pessoaB = randomUUID();
  await tenant.run(B, async (tx) => {
    await tx.empresaCliente.create({
      data: {
        id: empresaB,
        escritorioId: B,
        nome: 'Empresa B',
        cnpj: '11222333000181',
      },
    });
    await tx.pessoa.create({
      data: { id: pessoaB, escritorioId: B, nome: 'x' },
    });
    await tx.admissao.create({
      data: {
        id: admissaoB,
        escritorioId: B,
        empresaClienteId: empresaB,
        pessoaId: pessoaB,
        cargo: 'Analista',
        dataInicio: new Date('2027-01-04T00:00:00Z'),
        status: 'AGUARDANDO_CANDIDATO',
        criadoPorId: UB,
      },
    });
    await tx.lembrete.create({
      data: {
        escritorioId: B,
        titulo: 'do-B',
        venceEm: new Date('2026-12-10T00:00:00Z'),
        criadoPorId: UB,
      },
    });
  });
  await tenant.run(A, (tx) =>
    tx.lembrete.create({
      data: {
        escritorioId: A,
        titulo: 'do-A',
        venceEm: new Date('2026-12-10T00:00:00Z'),
        criadoPorId: UA,
      },
    }),
  );
});

afterAll(async () => {
  await apagarEscritorios([A, B]);
  await prisma.$disconnect();
});

describe('catalogo de RLS da tabela Lembrete', () => {
  it('ENABLE e FORCE ativos e a policy tenant_isolation existe', async () => {
    const [linha] = await prisma.$queryRaw<
      { relrowsecurity: boolean; relforcerowsecurity: boolean }[]
    >`SELECT relrowsecurity, relforcerowsecurity FROM pg_class WHERE relname = 'Lembrete' AND relkind = 'r'`;
    expect(linha).toEqual({ relrowsecurity: true, relforcerowsecurity: true });
    const politicas = await prisma.$queryRaw<{ policyname: string }[]>`
      SELECT policyname FROM pg_policies WHERE tablename = 'Lembrete'`;
    expect(politicas.map((p) => p.policyname)).toEqual(['tenant_isolation']);
  });
});

describe('isolamento por escritorio', () => {
  it('sem contexto de tenant, SELECT devolve zero linhas', async () => {
    expect(await prisma.lembrete.findMany()).toEqual([]);
  });

  it('com contexto do A, nao ve a linha do B', async () => {
    const visto = await tenant.run(A, (tx) =>
      tx.lembrete.findMany({ select: { titulo: true } }),
    );
    expect(visto.map((l) => l.titulo)).toEqual(['do-A']);
  });

  it('INSERT com escritorioId do B sob contexto A e barrado (WITH CHECK)', async () => {
    await expect(
      tenant.run(A, (tx) =>
        tx.lembrete.createMany({
          data: [
            {
              escritorioId: B,
              titulo: 'intruso',
              venceEm: new Date(),
              criadoPorId: UA,
            },
          ],
        }),
      ),
    ).rejects.toThrow(/row-level security/);
  });

  it('UPDATE de linha do B sob contexto A afeta zero linhas', async () => {
    const r = await tenant.run(A, (tx) =>
      tx.lembrete.updateMany({
        where: { escritorioId: B },
        data: { titulo: 'trocado' },
      }),
    );
    expect(r.count).toBe(0);
  });
});

describe('FK composta com escritorioId', () => {
  it('admissao de outro escritorio (escritorioId A) e barrada pela FK', async () => {
    await expect(
      tenant.run(A, (tx) =>
        tx.lembrete.createMany({
          data: [
            {
              escritorioId: A,
              titulo: 'x',
              venceEm: new Date(),
              admissaoId: admissaoB,
              criadoPorId: UA,
            },
          ],
        }),
      ),
    ).rejects.toThrow(/foreign key/i);
  });

  it('criador de outro escritorio e barrado pela FK', async () => {
    await expect(
      tenant.run(A, (tx) =>
        tx.lembrete.createMany({
          data: [
            {
              escritorioId: A,
              titulo: 'x',
              venceEm: new Date(),
              criadoPorId: UB,
            },
          ],
        }),
      ),
    ).rejects.toThrow(/foreign key/i);
  });
});

describe('privilegios de praxis_rh_app', () => {
  it('UPDATE de criadoPorId e negado (so titulo, venceEm, concluidoEm e concluidoPorId)', async () => {
    await expect(
      tenant.run(A, (tx) =>
        tx.lembrete.updateMany({
          where: { escritorioId: A },
          data: { criadoPorId: UB },
        }),
      ),
    ).rejects.toThrow(/permission denied/);
  });

  it('DELETE de Lembrete e permitido pelo grant (a regra de quem apaga fica no service)', async () => {
    const id = await tenant.run(A, async (tx) => {
      const l = await tx.lembrete.create({
        data: {
          escritorioId: A,
          titulo: 'apagar',
          venceEm: new Date(),
          criadoPorId: UA,
        },
      });
      return l.id;
    });
    const r = await tenant.run(A, (tx) =>
      tx.lembrete.deleteMany({ where: { id } }),
    );
    expect(r.count).toBe(1);
  });
});
