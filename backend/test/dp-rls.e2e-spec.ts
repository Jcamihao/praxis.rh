import { randomUUID } from 'node:crypto';
import { apagarEscritorios } from './acesso-owner';
import { criarEscritorio, criarUsuario, prisma, tenant } from './auth-fixtures';

// RLS, grants e constraints das tabelas do DP, como praxis_rh_app (DATABASE_URL).
// Fase 1: isolamento por escritorio nas tabelas tenant, UPDATE apenas em
// Afastamento.fim/atualizadoEm e ChecklistPasso.feitoEm/feitoPorId, nada de DELETE,
// ChecklistParametro e TabelaPrazoAfastamento somente leitura. Fase 2 soma o bloco de
// saude (Aso, Cat, PeriodicidadeOverride, PgrResumo) com grants colunares proprios e a
// TabelaPeriodicidade global imutavel.
const TABELAS_TENANT = [
  'Afastamento',
  'AfastamentoProrrogacao',
  'Checklist',
  'ChecklistPasso',
  'ChecklistParametro',
  'Aso',
  'Cat',
  'PeriodicidadeOverride',
  'PgrResumo',
  'AssinaturaDocumento',
];
const sufixo = randomUUID().slice(0, 8);
let A: string;
let B: string;
let usuarioA: string;
let usuarioB: string;
let empresaA: string;
let empresaB: string;
let vinculoA: string;
let vinculoB: string;
let admissaoA: string;
let afastamentoA: string;
let checklistA: string;
let passoA: string;
let asoA: string;
let pgrA: string;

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
  A = await criarEscritorio(`DRA-${sufixo}`);
  B = await criarEscritorio(`DRB-${sufixo}`);
  usuarioA = (
    await criarUsuario(A, { nome: 'UA', email: `dra-${sufixo}@teste.local` })
  ).id;
  usuarioB = (
    await criarUsuario(B, { nome: 'UB', email: `drb-${sufixo}@teste.local` })
  ).id;
  empresaA = randomUUID();
  empresaB = randomUUID();
  await tenant.run(A, (tx) =>
    tx.empresaCliente.create({
      data: {
        id: empresaA,
        escritorioId: A,
        nome: 'EA',
        cnpj: '11222333000308',
      },
    }),
  );
  await tenant.run(B, (tx) =>
    tx.empresaCliente.create({
      data: {
        id: empresaB,
        escritorioId: B,
        nome: 'EB',
        cnpj: '11222333000308',
      },
    }),
  );
  vinculoA = await vinculoDe(A, usuarioA, empresaA);
  vinculoB = await vinculoDe(B, usuarioB, empresaB);
  afastamentoA = randomUUID();
  admissaoA = randomUUID();
  checklistA = randomUUID();
  passoA = randomUUID();
  asoA = randomUUID();
  pgrA = randomUUID();
  await tenant.run(
    A,
    async (tx) => {
      const pessoaAdm = await tx.pessoa.create({
        data: { escritorioId: A, nome: 'Admitido RLS' },
      });
      await tx.admissao.create({
        data: {
          id: admissaoA,
          escritorioId: A,
          empresaClienteId: empresaA,
          pessoaId: pessoaAdm.id,
          cargo: 'Operador',
          dataInicio: new Date('2026-12-01T00:00:00Z'),
          status: 'COMPLETA',
          completaEm: new Date('2026-12-01T12:00:00Z'),
          criadoPorId: usuarioA,
        },
      });
      await tx.afastamento.create({
        data: {
          id: afastamentoA,
          escritorioId: A,
          empresaClienteId: empresaA,
          vinculoId: vinculoA,
          especieCifrada: 'EspecieCifrada',
          inicio: new Date('2026-11-02T00:00:00Z'),
          fim: new Date('2026-11-30T00:00:00Z'),
          criadoPorId: usuarioA,
        },
      });
      await tx.checklist.create({
        data: {
          id: checklistA,
          escritorioId: A,
          empresaClienteId: empresaA,
          templateCodigo: 'ADMISSAO',
          admissaoId: admissaoA,
          evento: 'ADMISSAO',
          eventoId: admissaoA,
        },
      });
      await tx.aso.create({
        data: {
          id: asoA,
          escritorioId: A,
          empresaClienteId: empresaA,
          vinculoId: vinculoA,
          tipo: 'PERIODICO',
          realizadaEm: new Date('2026-12-01T00:00:00Z'),
          resultadoCifrada: 'ResultadoCifrada',
          emissorCifrada: 'EmissorCifrada',
          criadoPorId: usuarioA,
        },
      });
      await tx.pgrResumo.create({
        data: {
          id: pgrA,
          escritorioId: A,
          empresaClienteId: empresaA,
          risco: 'GRAU_1',
          agentesCifrada: 'AgentesCifrada',
          atualizadoPorId: usuarioA,
        },
      });
      await tx.checklistPasso.create({
        data: {
          id: passoA,
          escritorioId: A,
          checklistId: checklistA,
          codigo: 'ASO_ADMISSIONAL',
          titulo: 'ASO admissional',
          alvoEm: new Date('2026-12-01T00:00:00Z'),
          papel: 'ANALISTA',
        },
      });
    },
    { usuarioId: usuarioA },
  );
});

afterAll(async () => {
  await apagarEscritorios([A, B]);
  await prisma.$disconnect();
});

describe('catalogo de RLS das tabelas do DP', () => {
  it.each(TABELAS_TENANT)(
    '%s: ENABLE + FORCE e politica tenant_isolation',
    async (tabela) => {
      const [linha] = await prisma.$queryRaw<
        { relrowsecurity: boolean; relforcerowsecurity: boolean }[]
      >`
      SELECT relrowsecurity, relforcerowsecurity FROM pg_class WHERE relname = ${tabela} AND relkind = 'r'`;
      expect(linha).toEqual({
        relrowsecurity: true,
        relforcerowsecurity: true,
      });
      const politicas = await prisma.$queryRaw<{ policyname: string }[]>`
      SELECT policyname FROM pg_policies WHERE tablename = ${tabela}`;
      expect(politicas.map((p) => p.policyname)).toEqual(['tenant_isolation']);
    },
  );

  it('TabelaPeriodicidade e global: sem politica, grant SELECT-only ja coberto em dp-saude', async () => {
    const politicas = await prisma.$queryRaw<{ policyname: string }[]>`
      SELECT policyname FROM pg_policies WHERE tablename = 'TabelaPeriodicidade'`;
    expect(politicas).toEqual([]);
  });

  it('TabelaPrazoAfastamento e global: sem politica de tenant, o que segura o app e o grant', async () => {
    const politicas = await prisma.$queryRaw<{ policyname: string }[]>`
      SELECT policyname FROM pg_policies WHERE tablename = 'TabelaPrazoAfastamento'`;
    expect(politicas).toEqual([]);
    const seed = await prisma.tabelaPrazoAfastamento.findMany({
      select: { codigo: true },
      orderBy: { codigo: 'asc' },
    });
    expect(seed.map((s) => s.codigo)).toEqual([
      'CONCESSAO_ATE_15',
      'CONCESSAO_MAIOR_15',
      'FIM_AFASTAMENTO',
      'NOVA_DOENCA_NO_PRAZO',
      'SOMATORIO_60',
    ]);
  });
});

describe('isolamento por escritorio', () => {
  it('sem contexto, nenhuma linha do DP e visivel', async () => {
    expect(await prisma.afastamento.findMany()).toEqual([]);
    expect(await prisma.checklist.findMany()).toEqual([]);
    expect(await prisma.aso.findMany()).toEqual([]);
    expect(await prisma.pgrResumo.findMany()).toEqual([]);
  });

  it('com contexto do B, o afastamento e o checklist do A nao aparecem', async () => {
    const afastamentos = await tenant.run(B, (tx) =>
      tx.afastamento.findMany({ select: { id: true } }),
    );
    expect(afastamentos.map((a) => a.id)).not.toContain(afastamentoA);
    const checklists = await tenant.run(B, (tx) =>
      tx.checklist.findMany({ select: { id: true } }),
    );
    expect(checklists.map((c) => c.id)).not.toContain(checklistA);
  });

  it('com contexto do B, o ASO do A nao aparece', async () => {
    const asos = await tenant.run(B, (tx) =>
      tx.aso.findMany({ select: { id: true } }),
    );
    expect(asos.map((a) => a.id)).not.toContain(asoA);
  });

  it('gravar ASO com vinculo de outro escritorio (FK composta): recusado', async () => {
    await expect(
      tenant.run(A, (tx) =>
        tx.aso.create({
          data: {
            escritorioId: A,
            empresaClienteId: empresaB,
            vinculoId: vinculoB,
            tipo: 'PERIODICO',
            realizadaEm: new Date('2026-12-01T00:00:00Z'),
            resultadoCifrada: 'E',
            emissorCifrada: 'E',
            criadoPorId: usuarioA,
          },
        }),
      ),
    ).rejects.toThrow();
  });

  it('gravar afastamento com vinculo de outro escritorio (FK composta): recusado', async () => {
    await expect(
      tenant.run(A, (tx) =>
        tx.afastamento.create({
          data: {
            escritorioId: A,
            empresaClienteId: empresaA,
            vinculoId: vinculoB,
            especieCifrada: 'EspecieCifrada',
            inicio: new Date('2026-11-02T00:00:00Z'),
            criadoPorId: usuarioA,
          },
        }),
      ),
    ).rejects.toThrow();
  });

  it('gravar afastamento de outro escritorio sob contexto A: recusado pela RLS', async () => {
    await expect(
      tenant.run(A, (tx) =>
        tx.afastamento.create({
          data: {
            escritorioId: B,
            empresaClienteId: empresaB,
            vinculoId: vinculoB,
            especieCifrada: 'EspecieCifrada',
            inicio: new Date('2026-11-02T00:00:00Z'),
            criadoPorId: usuarioB,
          },
        }),
      ),
    ).rejects.toThrow();
  });
});

describe('constraints', () => {
  it('fim antes do inicio (CHECK de Afastamento): recusado', async () => {
    await expect(
      tenant.run(
        A,
        (tx) =>
          tx.$executeRaw`UPDATE "Afastamento" SET "fim" = DATE '2026-11-01' WHERE "id" = ${afastamentoA}`,
      ),
    ).rejects.toThrow();
  });

  it('prorrogacao com periodo invertido (CHECK): recusado', async () => {
    await expect(
      tenant.run(A, (tx) =>
        tx.afastamentoProrrogacao.create({
          data: {
            escritorioId: A,
            afastamentoId: afastamentoA,
            inicio: new Date('2026-12-20T00:00:00Z'),
            fim: new Date('2026-12-10T00:00:00Z'),
            criadoPorId: usuarioA,
          },
        }),
      ),
    ).rejects.toThrow();
  });

  it('ChecklistPasso com feitoPorId sem feitoEm (CHECK de conclusao pareada): recusado', async () => {
    await expect(
      tenant.run(
        A,
        (tx) =>
          tx.$executeRaw`UPDATE "ChecklistPasso" SET "feitoPorId" = ${usuarioA} WHERE "id" = ${passoA}`,
      ),
    ).rejects.toThrow();
  });

  it('evento desconhecido no Checklist (CHECK fechado): recusado', async () => {
    await expect(
      tenant.run(A, (tx) =>
        tx.checklist.create({
          data: {
            escritorioId: A,
            empresaClienteId: empresaA,
            templateCodigo: 'ADMISSAO',
            evento: 'DESLIGAMENTO',
            eventoId: admissaoA,
          },
        }),
      ),
    ).rejects.toThrow();
  });
});

describe('grants do papel do app', () => {
  it('UPDATE de Afastamento fora de fim/atualizadoEm: negado', async () => {
    await expect(
      tenant.run(
        A,
        (tx) =>
          tx.$executeRaw`UPDATE "Afastamento" SET "inicio" = DATE '2026-01-01' WHERE "id" = ${afastamentoA}`,
      ),
    ).rejects.toThrow();
  });

  it('UPDATE de Aso fora de arquivoId: negado; a coluna liberada (arquivoId) passa', async () => {
    await expect(
      tenant.run(
        A,
        (tx) =>
          tx.$executeRaw`UPDATE "Aso" SET "tipo" = 'X' WHERE "id" = ${asoA}`,
      ),
    ).rejects.toThrow();
    const alteradas = await tenant.run(
      A,
      (tx) =>
        tx.$executeRaw`UPDATE "Aso" SET "arquivoId" = NULL WHERE "id" = ${asoA}`,
    );
    expect(alteradas).toBe(1);
  });

  it('UPDATE de Cat fora de enviadoEm: negado', async () => {
    await expect(
      tenant.run(A, (tx) => tx.$executeRaw`UPDATE "Cat" SET "tipo" = 'X'`),
    ).rejects.toThrow();
  });

  it('PeriodicidadeOverride nao aceita UPDATE nem DELETE do app', async () => {
    await expect(
      tenant.run(
        A,
        (tx) =>
          tx.$executeRaw`UPDATE "PeriodicidadeOverride" SET "codigo" = 'X'`,
      ),
    ).rejects.toThrow();
    await expect(
      tenant.run(
        A,
        (tx) => tx.$executeRaw`DELETE FROM "PeriodicidadeOverride"`,
      ),
    ).rejects.toThrow();
  });

  it('PgrResumo aceita UPDATE nos campos de revisao mas nunca DELETE', async () => {
    const alteradas = await tenant.run(
      A,
      (tx) =>
        tx.$executeRaw`UPDATE "PgrResumo" SET "risco" = 'GRAU_3' WHERE "id" = ${pgrA}`,
    );
    expect(alteradas).toBe(1);
    await expect(
      tenant.run(A, (tx) => tx.$executeRaw`DELETE FROM "PgrResumo"`),
    ).rejects.toThrow();
  });

  it('UPDATE de Checklist (tabela sem grant de UPDATE): negado', async () => {
    await expect(
      tenant.run(
        A,
        (tx) =>
          tx.$executeRaw`UPDATE "Checklist" SET "templateCodigo" = 'X' WHERE "id" = ${checklistA}`,
      ),
    ).rejects.toThrow();
  });

  it('UPDATE de ChecklistPasso fora de feitoEm/feitoPorId: negado', async () => {
    await expect(
      tenant.run(
        A,
        (tx) =>
          tx.$executeRaw`UPDATE "ChecklistPasso" SET "codigo" = 'OUTRO' WHERE "id" = ${passoA}`,
      ),
    ).rejects.toThrow();
  });

  it('escrever ChecklistParametro pelo app: negado (escrita e do dono, fase 3)', async () => {
    await expect(
      tenant.run(A, (tx) =>
        tx.checklistParametro.create({
          data: {
            escritorioId: A,
            empresaClienteId: empresaA,
            templateCodigo: 'ADMISSAO',
            offsetsDias: {},
          },
        }),
      ),
    ).rejects.toThrow();
  });

  it('DELETE em qualquer tabela do DP: negado (nada se apaga por baixo)', async () => {
    await expect(
      tenant.run(A, (tx) =>
        tx.afastamento.deleteMany({ where: { id: afastamentoA } }),
      ),
    ).rejects.toThrow();
    await expect(
      tenant.run(A, (tx) =>
        tx.checklistPasso.deleteMany({ where: { id: passoA } }),
      ),
    ).rejects.toThrow();
  });

  it('TabelaPrazoAfastamento e imutavel para o app: UPDATE/INSERT/DELETE negados, SELECT liberado', async () => {
    await expect(
      prisma.$executeRaw`UPDATE "TabelaPrazoAfastamento" SET "descricao" = 'adulterada' WHERE "codigo" = 'FIM_AFASTAMENTO'`,
    ).rejects.toThrow();
    await expect(
      prisma.$executeRaw`INSERT INTO "TabelaPrazoAfastamento" ("codigo", "descricao", "calc") VALUES ('CONCESSAO_MAIOR_15', 'x', 'DIA_16_DA_OCORRENCIA')`,
    ).rejects.toThrow();
    await expect(
      prisma.$executeRaw`DELETE FROM "TabelaPrazoAfastamento" WHERE "codigo" = 'FIM_AFASTAMENTO'`,
    ).rejects.toThrow();
    const lido = await prisma.tabelaPrazoAfastamento.findFirst({
      where: { codigo: 'FIM_AFASTAMENTO' },
    });
    expect(lido?.calc).toBe('DIA_15_MES_SEGUINTE');
  });
});
