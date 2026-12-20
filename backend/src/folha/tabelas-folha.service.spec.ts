import {
  MENSAGEM_SEM_TABELA_PARA_A_COMPETENCIA,
  TABELA_LEGAL_MALFORMADA,
  TabelasFolhaService,
} from './tabelas-folha.service';

// tx falso no padrao dos specs do repo: devolve linhas como o Prisma devolveria (Date no @db.Date,
// objeto no Json) e grava o `where` recebido para as assercoes de vigencia.
type LinhaFalsa = {
  id: string;
  tipo: string;
  de: Date;
  ate: Date | null;
  parametros: unknown;
  faixas: Array<{
    id: string;
    ordem: number;
    ateCentavos: number | null;
    aliquotaBps: number;
    deducaoCentavos: number;
  }>;
};

const linhaInss = (overrides: Partial<LinhaFalsa> = {}): LinhaFalsa => ({
  id: 'tabelalegal-inss-2026',
  tipo: 'INSS',
  de: new Date('2026-01-01T00:00:00.000Z'),
  ate: null,
  parametros: { teto: 847_555 },
  faixas: [
    {
      id: 'inss-2026-1',
      ordem: 1,
      ateCentavos: 162_100,
      aliquotaBps: 750,
      deducaoCentavos: 0,
    },
    {
      id: 'inss-2026-2',
      ordem: 2,
      ateCentavos: 290_284,
      aliquotaBps: 900,
      deducaoCentavos: 2_432,
    },
    {
      id: 'inss-2026-3',
      ordem: 3,
      ateCentavos: 435_427,
      aliquotaBps: 1_200,
      deducaoCentavos: 11_140,
    },
    {
      id: 'inss-2026-4',
      ordem: 4,
      ateCentavos: 847_555,
      aliquotaBps: 1_400,
      deducaoCentavos: 19_849,
    },
  ],
  ...overrides,
});

const linhaIrrf = (overrides: Partial<LinhaFalsa> = {}): LinhaFalsa => ({
  id: 'tabelalegal-irrf-2026',
  tipo: 'IRRF_MENSAL',
  de: new Date('2026-01-01T00:00:00.000Z'),
  ate: null,
  parametros: {
    deducaoPorDependente: 18_959,
    descontoSimplificado: 60_720,
    redutor: {
      zeraAteRendimento: 500_000,
      limiteCredito: 31_289,
      corteRendimento: 735_000,
      constante: 97_862,
      fatorPorMilhao: 133_145,
    },
  },
  faixas: [
    {
      id: 'irrf-2026-1',
      ordem: 1,
      ateCentavos: 242_880,
      aliquotaBps: 0,
      deducaoCentavos: 0,
    },
    {
      id: 'irrf-2026-2',
      ordem: 2,
      ateCentavos: 282_665,
      aliquotaBps: 750,
      deducaoCentavos: 18_216,
    },
    {
      id: 'irrf-2026-3',
      ordem: 3,
      ateCentavos: 375_105,
      aliquotaBps: 1_500,
      deducaoCentavos: 39_416,
    },
    {
      id: 'irrf-2026-4',
      ordem: 4,
      ateCentavos: 466_468,
      aliquotaBps: 2_250,
      deducaoCentavos: 67_549,
    },
    {
      id: 'irrf-2026-5',
      ordem: 5,
      ateCentavos: null,
      aliquotaBps: 2_750,
      deducaoCentavos: 90_873,
    },
  ],
  ...overrides,
});

const linhaMinimo = (): LinhaFalsa => ({
  id: 'tabelalegal-minimo-2026',
  tipo: 'MINIMO',
  de: new Date('2026-01-01T00:00:00.000Z'),
  ate: null,
  parametros: { valor: 162_100 },
  faixas: [],
});

const linhaSalarioFamilia = (): LinhaFalsa => ({
  id: 'tabelalegal-sfam-2026',
  tipo: 'SALARIO_FAMILIA',
  de: new Date('2026-01-01T00:00:00.000Z'),
  ate: null,
  parametros: { teto: 198_038, valor: 6_754 },
  faixas: [],
});

function montar(linhas: LinhaFalsa[]) {
  const findMany = jest.fn(() => Promise.resolve(linhas));
  const tx = { tabelaLegal: { findMany } };
  return { service: new TabelasFolhaService(), tx: tx as never, findMany };
}

const ano2026 = { ano: 2026, mes: 3 };

describe('TabelasFolhaService.resolver', () => {
  it('resolve as quatro tabelas da competencia como objeto de dominio (sem Prisma no retorno)', async () => {
    const { service, tx } = montar([
      linhaInss(),
      linhaIrrf(),
      linhaMinimo(),
      linhaSalarioFamilia(),
    ]);
    const resolvidas = await service.resolver(tx, ano2026);
    expect(resolvidas.inss).toEqual({
      de: '2026-01-01',
      ate: null,
      teto: 847_555,
      faixas: [
        { ate: 162_100, aliquotaBps: 750, deducao: 0 },
        { ate: 290_284, aliquotaBps: 900, deducao: 2_432 },
        { ate: 435_427, aliquotaBps: 1_200, deducao: 11_140 },
        { ate: 847_555, aliquotaBps: 1_400, deducao: 19_849 },
      ],
    });
    expect(resolvidas.irrf.deducaoPorDependente).toBe(18_959);
    expect(resolvidas.irrf.descontoSimplificado).toBe(60_720);
    expect(resolvidas.irrf.redutor).toEqual({
      zeraAteRendimento: 500_000,
      limiteCredito: 31_289,
      corteRendimento: 735_000,
      constante: 97_862,
      fatorPorMilhao: 133_145,
    });
    expect(resolvidas.irrf.faixas).toHaveLength(5);
    expect(resolvidas.salarioMinimo).toBe(162_100);
    expect(resolvidas.salarioFamilia).toEqual({ teto: 198_038, valor: 6_754 });
  });

  it('busca so linha nacional na vigencia da competencia (fevereiro bissexto nos bordes)', async () => {
    const { service, tx, findMany } = montar([
      linhaInss(),
      linhaIrrf(),
      linhaMinimo(),
      linhaSalarioFamilia(),
    ]);
    await service.resolver(tx, { ano: 2028, mes: 2 });
    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          escritorioId: null,
          tipo: { in: ['INSS', 'IRRF_MENSAL', 'MINIMO', 'SALARIO_FAMILIA'] },
          de: { lte: new Date('2028-02-29T00:00:00.000Z') },
          OR: [
            { ate: null },
            { ate: { gte: new Date('2028-02-01T00:00:00.000Z') } },
          ],
        },
      }),
    );
  });

  it('competencia em ano sem tabela: erro explícito, nunca calculo silencioso', async () => {
    const { service, tx } = montar([]);
    await expect(service.resolver(tx, { ano: 2027, mes: 1 })).rejects.toThrow(
      MENSAGEM_SEM_TABELA_PARA_A_COMPETENCIA,
    );
  });

  it('faltou UMA das quatro tabelas: mesmo erro explícito', async () => {
    const { service, tx } = montar([
      linhaInss(),
      linhaMinimo(),
      linhaSalarioFamilia(),
    ]);
    await expect(service.resolver(tx, ano2026)).rejects.toThrow(
      MENSAGEM_SEM_TABELA_PARA_A_COMPETENCIA,
    );
  });

  it('duas vigencias do mesmo tipo cobrindo a competencia: nao escolhe em segredo', async () => {
    const { service, tx } = montar([
      linhaInss(),
      linhaInss({
        id: 'inss-2026-bis',
        de: new Date('2026-02-01T00:00:00.000Z'),
      }),
      linhaIrrf(),
      linhaMinimo(),
      linhaSalarioFamilia(),
    ]);
    await expect(service.resolver(tx, ano2026)).rejects.toThrow(
      MENSAGEM_SEM_TABELA_PARA_A_COMPETENCIA,
    );
  });

  it('tabela sem faixas ou com parametros fora do formato: malformada, nao zero', async () => {
    const semFaixas = montar([
      linhaInss({ faixas: [] }),
      linhaIrrf(),
      linhaMinimo(),
      linhaSalarioFamilia(),
    ]);
    await expect(
      semFaixas.service.resolver(semFaixas.tx, ano2026),
    ).rejects.toThrow(TABELA_LEGAL_MALFORMADA);

    const semTeto = montar([
      linhaInss({ parametros: {} }),
      linhaIrrf(),
      linhaMinimo(),
      linhaSalarioFamilia(),
    ]);
    await expect(semTeto.service.resolver(semTeto.tx, ano2026)).rejects.toThrow(
      TABELA_LEGAL_MALFORMADA,
    );

    const redutorIncompleto = montar([
      linhaInss(),
      linhaIrrf({
        parametros: {
          deducaoPorDependente: 18_959,
          descontoSimplificado: 60_720,
          redutor: { zeraAteRendimento: 500_000 },
        },
      }),
      linhaMinimo(),
      linhaSalarioFamilia(),
    ]);
    await expect(
      redutorIncompleto.service.resolver(redutorIncompleto.tx, ano2026),
    ).rejects.toThrow(TABELA_LEGAL_MALFORMADA);
  });

  it('IRRF sem redutor parametrico (ano futuro sem Lei 15.270) resolve com redutor null', async () => {
    const { service, tx } = montar([
      linhaInss(),
      linhaIrrf({
        parametros: {
          deducaoPorDependente: 18_959,
          descontoSimplificado: 60_720,
        },
      }),
      linhaMinimo(),
      linhaSalarioFamilia(),
    ]);
    const resolvidas = await service.resolver(tx, ano2026);
    expect(resolvidas.irrf.redutor).toBeNull();
  });
});
