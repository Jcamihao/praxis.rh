import { randomUUID } from 'node:crypto';
import { apagarEscritorios, comoOwner } from './acesso-owner';
import { criarEscritorio, criarUsuario, prisma, tenant } from './auth-fixtures';

// RLS e FKs da tabela PendenciaRegra, como praxis_rh_app. Sem contexto nao ve nada; nao grava linha
// de outro escritorio; FK composta barra vinculo, lembrete ou usuario de outro escritorio.
const sufixo = randomUUID().slice(0, 8);
let A: string;
let B: string;
let UA: string;
let UB: string;
let vinculoB: string;
let lembreteB: string;
const CNPJ_B = '99888777000166';

beforeAll(async () => {
  A = await criarEscritorio(`PRA-${sufixo}`);
  B = await criarEscritorio(`PRB-${sufixo}`);
  UA = (
    await criarUsuario(A, { nome: 'U A', email: `pra-${sufixo}@teste.local` })
  ).id;
  UB = (
    await criarUsuario(B, { nome: 'U B', email: `prb-${sufixo}@teste.local` })
  ).id;
  const empresaB = randomUUID();
  const pessoaB = randomUUID();
  const admissaoB = randomUUID();
  vinculoB = randomUUID();
  lembreteB = randomUUID();
  await tenant.run(B, async (tx) => {
    await tx.empresaCliente.create({
      data: { id: empresaB, escritorioId: B, nome: 'Empresa B', cnpj: CNPJ_B },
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
    await tx.vinculo.create({
      data: {
        id: vinculoB,
        escritorioId: B,
        pessoaId: pessoaB,
        empresaClienteId: empresaB,
        cargo: 'Analista',
        dataAdmissao: new Date('2027-01-04T00:00:00Z'),
        admissaoId: admissaoB,
        criadoPorId: UB,
      },
    });
    await tx.lembrete.create({
      data: {
        id: lembreteB,
        escritorioId: B,
        titulo: 'do-B',
        venceEm: new Date('2026-12-10T00:00:00Z'),
        criadoPorId: UB,
      },
    });
  });
});

afterAll(async () => {
  await apagarEscritorios([A, B]);
  await prisma.$disconnect();
});

async function criarPendenciaEm(
  escritorioId: string,
  usuarioId: string,
  lembreteId?: string,
  vinculoId?: string,
) {
  return tenant.run(escritorioId, (tx) =>
    tx.pendenciaRegra.create({
      data: {
        id: randomUUID(),
        escritorioId,
        origem: 'DOCUMENTO_VENCENDO',
        chave: 'RLS:' + randomUUID(),
        titulo: 'x',
        venceEm: new Date('2026-12-20T00:00:00Z'),
        estado: lembreteId ? 'ACEITA' : 'SUGERIDA',
        lembreteId: lembreteId ?? null,
        decididoPorId: lembreteId ? usuarioId : null,
        decididoEm: lembreteId ? new Date() : null,
        vinculoId: vinculoId ?? null,
      },
    }),
  );
}

describe('catalogo de RLS da tabela PendenciaRegra', () => {
  it('ENABLE e FORCE ativos e a policy tenant_isolation existe', async () => {
    const [linha] = await prisma.$queryRaw<
      { relrowsecurity: boolean; relforcerowsecurity: boolean }[]
    >`
      SELECT relrowsecurity, relforcerowsecurity FROM pg_class WHERE relname = 'PendenciaRegra' AND relkind = 'r'`;
    expect(linha).toEqual({ relrowsecurity: true, relforcerowsecurity: true });
    const politicas = await prisma.$queryRaw<{ policyname: string }[]>`
      SELECT policyname FROM pg_policies WHERE tablename = 'PendenciaRegra'`;
    expect(politicas.map((p) => p.policyname)).toEqual(['tenant_isolation']);
  });
});

describe('isolamento por escritorio', () => {
  beforeAll(async () => {
    await criarPendenciaEm(A, UA);
  });

  it('sem contexto de tenant, SELECT devolve zero linhas', async () => {
    expect(await prisma.pendenciaRegra.findMany()).toEqual([]);
  });

  it('com contexto do B, nao ve a pendencia do A', async () => {
    const vistas = await tenant.run(B, (tx) =>
      tx.pendenciaRegra.findMany({ select: { escritorioId: true } }),
    );
    expect(vistas.every((p) => p.escritorioId === B)).toBe(true);
  });

  it('INSERT com escritorioId do A sob contexto do B e barrado (WITH CHECK)', async () => {
    await expect(
      tenant.run(B, (tx) =>
        tx.pendenciaRegra.createMany({
          data: [
            {
              escritorioId: A,
              origem: 'DOCUMENTO_VENCENDO',
              chave: 'intruso',
              titulo: 'x',
              venceEm: new Date(),
              estado: 'SUGERIDA',
            },
          ],
        }),
      ),
    ).rejects.toThrow(/row-level security/);
  });

  it('UPDATE de linha do A sob contexto do B afeta zero linhas', async () => {
    const r = await tenant.run(B, (tx) =>
      tx.pendenciaRegra.updateMany({
        where: { escritorioId: A },
        data: {
          estado: 'DISPENSADA',
          decididoEm: new Date(),
          decididoPorId: UB,
        },
      }),
    );
    expect(r.count).toBe(0);
  });
});

describe('FK composta com escritorioId', () => {
  it('vinculo de outro escritorio e barrado pela FK', async () => {
    await expect(
      tenant.run(A, (tx) =>
        tx.pendenciaRegra.createMany({
          data: [
            {
              escritorioId: A,
              origem: 'DOCUMENTO_VENCENDO',
              chave: 'fk-v',
              titulo: 'x',
              venceEm: new Date(),
              estado: 'SUGERIDA',
              vinculoId: vinculoB,
            },
          ],
        }),
      ),
    ).rejects.toThrow(/foreign key/i);
  });

  it('lembrete de outro escritorio e barrado pela FK', async () => {
    const decisor = UA;
    await expect(
      tenant.run(A, (tx) =>
        tx.pendenciaRegra.createMany({
          data: [
            {
              escritorioId: A,
              origem: 'DOCUMENTO_VENCENDO',
              chave: 'fk-l',
              titulo: 'x',
              venceEm: new Date(),
              estado: 'ACEITA',
              lembreteId: lembreteB,
              decididoPorId: decisor,
              decididoEm: new Date(),
            },
          ],
        }),
      ),
    ).rejects.toThrow(/foreign key/i);
  });
});

describe('CHECKs de estado', () => {
  it('ACEITA sem lembrete e barrada pelo banco', async () => {
    await expect(
      tenant.run(A, (tx) =>
        tx.pendenciaRegra.createMany({
          data: [
            {
              escritorioId: A,
              origem: 'DOCUMENTO_VENCENDO',
              chave: 'chk-a',
              titulo: 'x',
              venceEm: new Date(),
              estado: 'ACEITA',
              decididoPorId: UA,
              decididoEm: new Date(),
            },
          ],
        }),
      ),
    ).rejects.toThrow(/check/i);
  });

  it('estado fora da lista e barrado pelo banco', async () => {
    await expect(
      tenant.run(A, (tx) =>
        tx.pendenciaRegra.createMany({
          data: [
            {
              escritorioId: A,
              origem: 'DOCUMENTO_VENCENDO',
              chave: 'chk-e',
              titulo: 'x',
              venceEm: new Date(),
              estado: 'FANTASMA',
            },
          ],
        }),
      ),
    ).rejects.toThrow(/check/i);
  });

  it('chave vazia e barrada pelo banco', async () => {
    await expect(
      tenant.run(A, (tx) =>
        tx.pendenciaRegra.createMany({
          data: [
            {
              escritorioId: A,
              origem: 'DOCUMENTO_VENCENDO',
              chave: '',
              titulo: 'x',
              venceEm: new Date(),
              estado: 'SUGERIDA',
            },
          ],
        }),
      ),
    ).rejects.toThrow(/check/i);
  });

  it('SUGERIDA com marca de decisao e barrada pelo banco', async () => {
    await expect(
      tenant.run(A, (tx) =>
        tx.pendenciaRegra.createMany({
          data: [
            {
              escritorioId: A,
              origem: 'DOCUMENTO_VENCENDO',
              chave: 'chk-s',
              titulo: 'x',
              venceEm: new Date(),
              estado: 'SUGERIDA',
              decididoPorId: UA,
              decididoEm: new Date(),
            },
          ],
        }),
      ),
    ).rejects.toThrow(/check/i);
  });
});

describe('dono do banco (owner) ve a mesma regra de RLS', () => {
  it('owner com contexto do A nao ve linha do B', async () => {
    const vistas = await comoOwner(
      (tx) => tx.pendenciaRegra.findMany({ select: { escritorioId: true } }),
      A,
    );
    expect(vistas.every((p) => p.escritorioId === A)).toBe(true);
  });
});
