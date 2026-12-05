import { randomUUID } from 'node:crypto';
import { apagarEscritorios } from './acesso-owner';
import { criarEscritorio, criarUsuario, prisma, tenant } from './auth-fixtures';

// RLS, grants e constraints da tabela Ausencia, como praxis_rh_app (DATABASE_URL).
// Sem contexto nao ve nada; nao grava linha de outro escritorio; a FK composta barra vinculo alheio;
// o CHECK barra situacao PREVISTA fora de ferias/licenca e periodo invertido; grants barram UPDATE de criadoPorId e DELETE.
const sufixo = randomUUID().slice(0, 8);
let A: string;
let B: string;
let usuarioA: string;
let usuarioB: string;
let empresaA: string;
let empresaB: string;
let vinculoA: string;
let vinculoB: string;
let ausenciaA: string;

async function vinculoDe(
  escritorioId: string,
  usuarioId: string,
  empresaId: string,
): Promise<string> {
  const id = randomUUID();
  const pessoaId = randomUUID();
  await tenant.run(
    escritorioId,
    async (tx) => {
      await tx.pessoa.create({
        data: { id: pessoaId, escritorioId, nome: 'RLS' },
      });
      await tx.vinculo.create({
        data: {
          id,
          escritorioId,
          pessoaId,
          empresaClienteId: empresaId,
          cargo: 'Analista',
          dataAdmissao: new Date('2024-01-15T00:00:00Z'),
          criadoPorId: usuarioId,
        },
      });
    },
    { usuarioId },
  );
  return id;
}

beforeAll(async () => {
  A = await criarEscritorio(`RA-${sufixo}`);
  B = await criarEscritorio(`RB-${sufixo}`);
  usuarioA = (
    await criarUsuario(A, { nome: 'UA', email: `ra-${sufixo}@teste.local` })
  ).id;
  usuarioB = (
    await criarUsuario(B, { nome: 'UB', email: `rb-${sufixo}@teste.local` })
  ).id;
  empresaA = randomUUID();
  empresaB = randomUUID();
  await tenant.run(A, (tx) =>
    tx.empresaCliente.create({
      data: {
        id: empresaA,
        escritorioId: A,
        nome: 'EA',
        cnpj: '11222333000181',
      },
    }),
  );
  await tenant.run(B, (tx) =>
    tx.empresaCliente.create({
      data: {
        id: empresaB,
        escritorioId: B,
        nome: 'EB',
        cnpj: '11222333000181',
      },
    }),
  );
  vinculoA = await vinculoDe(A, usuarioA, empresaA);
  vinculoB = await vinculoDe(B, usuarioB, empresaB);
  ausenciaA = randomUUID();
  await tenant.run(A, (tx) =>
    tx.ausencia.create({
      data: {
        id: ausenciaA,
        escritorioId: A,
        vinculoId: vinculoA,
        tipo: 'FALTA',
        inicio: new Date('2025-05-01T00:00:00Z'),
        fim: new Date('2025-05-01T00:00:00Z'),
        situacao: 'REGISTRADA',
        criadoPorId: usuarioA,
      },
    }),
  );
});

afterAll(async () => {
  await apagarEscritorios([A, B]);
  await prisma.$disconnect();
});

describe('catalogo de RLS da tabela Ausencia', () => {
  it('ENABLE + FORCE e politica tenant_isolation', async () => {
    const [linha] = await prisma.$queryRaw<
      { relrowsecurity: boolean; relforcerowsecurity: boolean }[]
    >`
      SELECT relrowsecurity, relforcerowsecurity FROM pg_class WHERE relname = 'Ausencia' AND relkind = 'r'`;
    expect(linha).toEqual({ relrowsecurity: true, relforcerowsecurity: true });
    const politicas = await prisma.$queryRaw<{ policyname: string }[]>`
      SELECT policyname FROM pg_policies WHERE tablename = 'Ausencia'`;
    expect(politicas.map((p) => p.policyname)).toEqual(['tenant_isolation']);
  });
});

describe('isolamento por escritorio', () => {
  it('sem contexto, nenhuma linha e visivel', async () => {
    expect(await prisma.ausencia.findMany()).toEqual([]);
  });

  it('com contexto do B, a ausencia do A nao aparece', async () => {
    const visto = await tenant.run(B, (tx) =>
      tx.ausencia.findMany({ select: { id: true } }),
    );
    expect(visto.map((a) => a.id)).not.toContain(ausenciaA);
  });

  it('gravar linha de outro escritorio sob contexto A: recusado pela RLS', async () => {
    await expect(
      tenant.run(A, (tx) =>
        tx.ausencia.create({
          data: {
            escritorioId: B,
            vinculoId: vinculoB,
            tipo: 'FALTA',
            inicio: new Date('2025-06-01T00:00:00Z'),
            fim: new Date('2025-06-01T00:00:00Z'),
            situacao: 'REGISTRADA',
            criadoPorId: usuarioA,
          },
        }),
      ),
    ).rejects.toThrow();
  });

  it('vinculo de outro escritorio na FK composta: recusado', async () => {
    await expect(
      tenant.run(A, (tx) =>
        tx.ausencia.create({
          data: {
            escritorioId: A,
            vinculoId: vinculoB,
            tipo: 'FALTA',
            inicio: new Date('2025-06-02T00:00:00Z'),
            fim: new Date('2025-06-02T00:00:00Z'),
            situacao: 'REGISTRADA',
            criadoPorId: usuarioA,
          },
        }),
      ),
    ).rejects.toThrow();
  });
});

describe('constraints', () => {
  it('ATESTADO nao nasce PREVISTA (CHECK): recusado', async () => {
    await expect(
      tenant.run(A, (tx) =>
        tx.ausencia.create({
          data: {
            escritorioId: A,
            vinculoId: vinculoA,
            tipo: 'ATESTADO',
            inicio: new Date('2025-06-03T00:00:00Z'),
            fim: new Date('2025-06-03T00:00:00Z'),
            situacao: 'PREVISTA',
            criadoPorId: usuarioA,
          },
        }),
      ),
    ).rejects.toThrow();
  });

  it('fim antes do inicio (CHECK): recusado', async () => {
    await expect(
      tenant.run(A, (tx) =>
        tx.ausencia.create({
          data: {
            escritorioId: A,
            vinculoId: vinculoA,
            tipo: 'FALTA',
            inicio: new Date('2025-06-05T00:00:00Z'),
            fim: new Date('2025-06-04T00:00:00Z'),
            situacao: 'REGISTRADA',
            criadoPorId: usuarioA,
          },
        }),
      ),
    ).rejects.toThrow();
  });

  it('CANCELADA exige canceladoEm (CHECK de cancelamento): recusado sem ele', async () => {
    await expect(
      tenant.run(
        A,
        (tx) =>
          tx.$executeRaw`UPDATE "Ausencia" SET "situacao" = 'CANCELADA' WHERE "id" = ${ausenciaA}`,
      ),
    ).rejects.toThrow();
  });
});

describe('grants do papel do app', () => {
  it('UPDATE de criadoPorId: negado (permissao de coluna)', async () => {
    await expect(
      tenant.run(
        A,
        (tx) =>
          tx.$executeRaw`UPDATE "Ausencia" SET "criadoPorId" = ${usuarioA} WHERE "id" = ${ausenciaA}`,
      ),
    ).rejects.toThrow();
  });

  it('DELETE: negado (ausencia cancela, nao apaga)', async () => {
    await expect(
      tenant.run(A, (tx) =>
        tx.ausencia.deleteMany({ where: { id: ausenciaA } }),
      ),
    ).rejects.toThrow();
  });
});
