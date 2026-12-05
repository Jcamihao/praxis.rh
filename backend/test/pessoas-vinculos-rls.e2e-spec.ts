import { randomUUID } from 'node:crypto';
import { apagarEscritorios } from './acesso-owner';
import { criarEscritorio, prisma, tenant } from './auth-fixtures';

// RLS, grants e constraints da tabela Vinculo, como praxis_rh_app (DATABASE_URL). Sem contexto nao ve
// nada, nao grava linha de outro escritorio, a FK composta barra pessoa/empresa/admissao alheios,
// o CHECK barra desligamento antes da admissao e o indice parcial barra dois ativos na mesma empresa.
const sufixo = randomUUID().slice(0, 8);
const CNPJ = '11222333000181';
let A: string;
let B: string;
let pessoaA: string;
let pessoaB: string;
let empresaA: string;
let empresaB: string;
let usuarioA: string;
let usuarioB: string;
let admissaoB: string;
let vinculoB: string;

beforeAll(async () => {
  A = await criarEscritorio(`VA-${sufixo}`);
  B = await criarEscritorio(`VB-${sufixo}`);
  pessoaA = randomUUID();
  pessoaB = randomUUID();
  empresaA = randomUUID();
  empresaB = randomUUID();
  usuarioA = randomUUID();
  usuarioB = randomUUID();
  admissaoB = randomUUID();
  vinculoB = randomUUID();
  await tenant.run(A, async (tx) => {
    await tx.usuario.create({
      data: {
        id: usuarioA,
        escritorioId: A,
        nome: 'U A',
        email: `va-${sufixo}@teste.local`,
        senhaHash: 'x',
      },
    });
    await tx.empresaCliente.create({
      data: { id: empresaA, escritorioId: A, nome: 'EA', cnpj: CNPJ },
    });
    await tx.pessoa.create({
      data: { id: pessoaA, escritorioId: A, nome: 'x' },
    });
  });
  await tenant.run(B, async (tx) => {
    await tx.usuario.create({
      data: {
        id: usuarioB,
        escritorioId: B,
        nome: 'U B',
        email: `vb-${sufixo}@teste.local`,
        senhaHash: 'x',
      },
    });
    await tx.empresaCliente.create({
      data: { id: empresaB, escritorioId: B, nome: 'EB', cnpj: CNPJ },
    });
    await tx.pessoa.create({
      data: { id: pessoaB, escritorioId: B, nome: 'y' },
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
        criadoPorId: usuarioB,
      },
    });
    await tx.vinculo.create({
      data: {
        id: vinculoB,
        escritorioId: B,
        pessoaId: pessoaB,
        empresaClienteId: empresaB,
        cargo: 'Analista',
        dataAdmissao: new Date('2026-06-01T00:00:00Z'),
        criadoPorId: usuarioB,
      },
    });
  });
});

afterAll(async () => {
  await apagarEscritorios([A, B]);
  await prisma.$disconnect();
});

const novoVinculo = (extra: Record<string, unknown> = {}) => ({
  escritorioId: A,
  pessoaId: pessoaA,
  empresaClienteId: empresaA,
  cargo: 'Analista',
  dataAdmissao: new Date('2026-06-01T00:00:00Z'),
  criadoPorId: usuarioA,
  ...extra,
});

describe('catalogo de RLS da tabela Vinculo', () => {
  it('ENABLE e FORCE ativos e a policy tenant_isolation existe', async () => {
    const [linha] = await prisma.$queryRaw<
      { relrowsecurity: boolean; relforcerowsecurity: boolean }[]
    >`SELECT relrowsecurity, relforcerowsecurity FROM pg_class WHERE relname = 'Vinculo' AND relkind = 'r'`;
    expect(linha).toEqual({ relrowsecurity: true, relforcerowsecurity: true });
    const politicas = await prisma.$queryRaw<{ policyname: string }[]>`
      SELECT policyname FROM pg_policies WHERE tablename = 'Vinculo'`;
    expect(politicas.map((p) => p.policyname)).toEqual(['tenant_isolation']);
  });
});

describe('isolamento por escritorio', () => {
  it('sem contexto de tenant, SELECT devolve zero linhas', async () => {
    expect(await prisma.vinculo.findMany()).toEqual([]);
  });

  it('com contexto do A, nao ve o vinculo do B', async () => {
    const visto = await tenant.run(A, (tx) =>
      tx.vinculo.findMany({ select: { id: true } }),
    );
    expect(visto.map((v) => v.id)).not.toContain(vinculoB);
  });

  it('INSERT com escritorioId do B sob contexto A e barrado (WITH CHECK)', async () => {
    await expect(
      tenant.run(A, (tx) =>
        tx.vinculo.createMany({ data: [novoVinculo({ escritorioId: B })] }),
      ),
    ).rejects.toThrow(/row-level security/);
  });

  it('UPDATE de vinculo do B sob contexto A afeta zero linhas', async () => {
    const r = await tenant.run(A, (tx) =>
      tx.vinculo.updateMany({
        where: { escritorioId: B },
        data: { cargo: 'trocado' },
      }),
    );
    expect(r.count).toBe(0);
  });
});

describe('FK composta com escritorioId', () => {
  it('pessoa de outro escritorio e barrada pela FK', async () => {
    await expect(
      tenant.run(A, (tx) =>
        tx.vinculo.createMany({ data: [novoVinculo({ pessoaId: pessoaB })] }),
      ),
    ).rejects.toThrow(/foreign key/i);
  });

  it('empresa de outro escritorio e barrada pela FK', async () => {
    await expect(
      tenant.run(A, (tx) =>
        tx.vinculo.createMany({
          data: [novoVinculo({ empresaClienteId: empresaB })],
        }),
      ),
    ).rejects.toThrow(/foreign key/i);
  });

  it('admissao de outro escritorio e barrada pela FK', async () => {
    await expect(
      tenant.run(A, (tx) =>
        tx.vinculo.createMany({
          data: [novoVinculo({ admissaoId: admissaoB })],
        }),
      ),
    ).rejects.toThrow(/foreign key/i);
  });
});

describe('constraints do banco', () => {
  it('desligamento antes da admissao e barrado pelo CHECK', async () => {
    await expect(
      tenant.run(A, (tx) =>
        tx.vinculo.createMany({
          data: [
            novoVinculo({ dataDesligamento: new Date('2026-05-01T00:00:00Z') }),
          ],
        }),
      ),
    ).rejects.toThrow(/check/i);
  });

  it('dois vinculos ativos na mesma empresa sao barrados pelo indice parcial', async () => {
    await tenant.run(A, (tx) =>
      tx.vinculo.createMany({ data: [novoVinculo()] }),
    );
    await expect(
      tenant.run(A, (tx) => tx.vinculo.createMany({ data: [novoVinculo()] })),
    ).rejects.toThrow(/unique/i);
  });

  it('dois vinculos da mesma admissao sao barrados pelo indice unico', async () => {
    const admissaoA = randomUUID();
    await tenant.run(A, (tx) =>
      tx.admissao.create({
        data: {
          id: admissaoA,
          escritorioId: A,
          empresaClienteId: empresaA,
          pessoaId: pessoaA,
          cargo: 'Analista',
          dataInicio: new Date('2027-01-04T00:00:00Z'),
          status: 'AGUARDANDO_CANDIDATO',
          criadoPorId: usuarioA,
        },
      }),
    );
    const encerrado = novoVinculo({
      admissaoId: admissaoA,
      dataDesligamento: new Date('2026-07-01T00:00:00Z'),
    });
    await tenant.run(A, (tx) => tx.vinculo.createMany({ data: [encerrado] }));
    await expect(
      tenant.run(A, (tx) => tx.vinculo.createMany({ data: [encerrado] })),
    ).rejects.toThrow(/unique/i);
  });
});

describe('gestor e area do vinculo', () => {
  const CNPJ_2 = '11444777000161';
  let empresaA2: string;
  let pessoaA2: string;
  const base = randomUUID();
  const outraEmpresa = randomUUID();
  const mesmaEmpresa = randomUUID();

  beforeAll(async () => {
    empresaA2 = randomUUID();
    pessoaA2 = randomUUID();
    await tenant.run(A, async (tx) => {
      await tx.empresaCliente.create({
        data: { id: empresaA2, escritorioId: A, nome: 'EA2', cnpj: CNPJ_2 },
      });
      await tx.pessoa.create({
        data: { id: pessoaA2, escritorioId: A, nome: 'z' },
      });
      await tx.vinculo.createMany({
        data: [
          novoVinculo({ id: base, pessoaId: pessoaA2 }),
          novoVinculo({
            id: outraEmpresa,
            pessoaId: pessoaA2,
            empresaClienteId: empresaA2,
          }),
          novoVinculo({
            id: mesmaEmpresa,
            pessoaId: pessoaA2,
            dataDesligamento: new Date('2026-07-01T00:00:00Z'),
          }),
        ],
      });
    });
  });

  it('gestor igual ao proprio vinculo e barrado pelo CHECK', async () => {
    await expect(
      tenant.run(A, (tx) =>
        tx.vinculo.updateMany({
          where: { id: base, escritorioId: A },
          data: { gestorVinculoId: base },
        }),
      ),
    ).rejects.toThrow(/check/i);
  });

  it('gestor de outro escritorio e barrado (gatilho antes da FK composta)', async () => {
    await expect(
      tenant.run(A, (tx) =>
        tx.vinculo.updateMany({
          where: { id: base, escritorioId: A },
          data: { gestorVinculoId: vinculoB },
        }),
      ),
    ).rejects.toThrow(/foreign key|gestor de outra empresa/i);
  });

  it('gestor de outra empresa-cliente e barrado pelo gatilho, no UPDATE e no INSERT', async () => {
    await expect(
      tenant.run(A, (tx) =>
        tx.vinculo.updateMany({
          where: { id: base, escritorioId: A },
          data: { gestorVinculoId: outraEmpresa },
        }),
      ),
    ).rejects.toThrow(/gestor de outra empresa/);
    await expect(
      tenant.run(A, (tx) =>
        tx.vinculo.createMany({
          data: [
            novoVinculo({
              pessoaId: pessoaA2,
              empresaClienteId: empresaA2,
              dataDesligamento: new Date('2026-07-01T00:00:00Z'),
              gestorVinculoId: base,
            }),
          ],
        }),
      ),
    ).rejects.toThrow(/gestor de outra empresa/);
  });

  it('gestor da mesma empresa passa', async () => {
    const { count } = await tenant.run(A, (tx) =>
      tx.vinculo.updateMany({
        where: { id: base, escritorioId: A },
        data: { gestorVinculoId: mesmaEmpresa },
      }),
    );
    expect(count).toBe(1);
  });

  it('area vazia ou com mais de 60 caracteres e barrada pelo CHECK', async () => {
    for (const area of ['', 'a'.repeat(61)]) {
      await expect(
        tenant.run(A, (tx) =>
          tx.vinculo.updateMany({
            where: { id: base, escritorioId: A },
            data: { area },
          }),
        ),
      ).rejects.toThrow(/check/i);
    }
  });
});

describe('privilegios de praxis_rh_app', () => {
  it('UPDATE de dataAdmissao e negado (so cargo e dataDesligamento)', async () => {
    await expect(
      tenant.run(A, (tx) =>
        tx.vinculo.updateMany({
          where: { escritorioId: A },
          data: { dataAdmissao: new Date('2026-01-01T00:00:00Z') },
        }),
      ),
    ).rejects.toThrow(/permission denied/);
  });

  it('DELETE de Vinculo e negado pelo grant', async () => {
    await expect(
      tenant.run(A, (tx) =>
        tx.vinculo.deleteMany({ where: { escritorioId: A } }),
      ),
    ).rejects.toThrow(/permission denied/);
  });
});
