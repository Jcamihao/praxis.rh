import { MENSAGEM_SEM_TABELA_PARA_A_COMPETENCIA } from './tabelas-folha.service';
import {
  ConflictException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { CalculoService } from './calculo.service';
import { snapshotZerado } from './regras/entrada';
import * as origensVerba from './regras/origens-verba';
import { comporLinha } from './regras/deducoes';
import type { EntradaLinha } from './regras/motor';
import type { ConvencaoSnapshot } from './regras/convencao';
import { inssDe, type TabelasResolvidas } from './regras/tabelas';
import { diasDoIntervalo } from '../ponto/regras/dias';
import { ehDiaDeTrabalho } from '../ponto/regras/calendario';
import { jornadaDaLinha } from '../ponto/regras/jornada';

const ator = { escritorioId: 'escritorio', usuarioId: 'usuario' };
const calculadaEm = new Date('2026-04-05T12:00:00Z');

// Marc.2026 sem feriados: seg-sex. O anchor 22 ancora o golden abaixo.
const diasUteis = diasDoIntervalo('2026-03-01', '2026-03-31').filter((dia) =>
  ehDiaDeTrabalho(dia, jornadaDaLinha(null), {
    diasNaoUteis: new Set<string>(),
    ausencias: [],
  }),
);

const tabelas: TabelasResolvidas = {
  inss: {
    de: '2026-01-01',
    ate: '2026-12-31',
    teto: 800_000,
    faixas: [{ ate: null, aliquotaBps: 1_000, deducao: 0 }],
  },
  irrf: {
    de: '2026-01-01',
    ate: '2026-12-31',
    faixas: [{ ate: null, aliquotaBps: 2_000, deducao: 0 }],
    deducaoPorDependente: 20_000,
    descontoSimplificado: 40_000,
    redutor: null,
  },
  salarioMinimo: 162_100,
  salarioFamilia: { teto: 198_038, valor: 6_754 },
};

function snapshotDe(vinculoId: string, extra = {}) {
  return {
    ...snapshotZerado(vinculoId),
    diasUteisMes: diasUteis.length,
    diasUteisTrabalhados: diasUteis.length,
    diasRepousoMes: 9,
    ...extra,
  };
}

function ambiente(
  opcoes: {
    estado?: 'ABERTA' | 'CONSOLIDADA' | 'CALCULADA';
    consolidados?: {
      vinculoId: string;
      dados: object;
      corrigidoEm?: Date | null;
    }[];
    dependentes?: {
      desde: Date;
      ate: Date | null;
      paraIrrf: boolean;
      paraSalarioFamilia: boolean;
    }[];
    convenio?: ConvencaoSnapshot;
    semTabela?: boolean;
  } = {},
) {
  const estado = opcoes.estado ?? 'CONSOLIDADA';
  const consolidados = opcoes.consolidados ?? [
    { vinculoId: 'a', dados: snapshotDe('a') },
    { vinculoId: 'b', dados: snapshotDe('b') },
  ];
  const competencias = {
    travarPara: jest.fn(() => {
      if (estado === 'ABERTA')
        throw new ConflictException('transicao invalida');
      return {
        id: 'competencia',
        empresaClienteId: 'empresa',
        ano: 2026,
        mes: 3,
        estado,
      };
    }),
  };
  const ponto = {
    carregarVinculos: jest.fn((_tx: unknown, _esc: string, where: object) => {
      const id = (where as { id: string }).id;
      return [
        {
          id,
          empresaClienteId: 'empresa',
          dataAdmissao: '2025-01-01',
          dataDesligamento: null,
        },
      ];
    }),
    carregarEscalas: jest.fn(() => ({
      jornadas: new Map(
        consolidados.map(({ vinculoId }) => [vinculoId, jornadaDaLinha(null)]),
      ),
      diasNaoUteis: new Set<string>(),
    })),
    carregarAusencias: jest.fn(() => Promise.resolve(new Map())),
  };
  const auditoria = { registrar: jest.fn() };
  const criptografia = {
    decifrar: jest.fn((_esc: string, valor: string) => valor),
  };
  const convencoes = { resolver: jest.fn(() => opcoes.convenio ?? null) };
  const tabelasSvc = {
    resolver: jest.fn(() => {
      if (opcoes.semTabela) {
        throw new UnprocessableEntityException(
          MENSAGEM_SEM_TABELA_PARA_A_COMPETENCIA,
        );
      }
      return tabelas;
    }),
  };
  const linhaCriada: object[] = [];
  const verbaCriadA: object[] = [];
  const tx = {
    consolidacaoVinculo: {
      findMany: jest.fn(() => consolidados),
    },
    mestreFolha: {
      findFirst: jest.fn(() => ({
        id: 'mestre',
        minutosMensais: 13_200,
        adicionalHe50Bps: 5_000,
        adicionalHe100Bps: 10_000,
        adicionalNoturnoBps: 2_000,
        horaNoturnaMinutos: 53,
        limiteHeMensalMinutos: 60,
        insalubridadeBps: null,
        periculosidadeBps: null,
        pencao: null,
        vtValorCentavos: null,
        beneficioValorCentavos: null,
        dependentes: opcoes.dependentes ?? [],
      })),
    },
    salarioVigencia: {
      findMany: jest.fn(() => [
        {
          id: 'salario',
          desde: new Date('2025-01-01T00:00:00Z'),
          ate: null,
          valorCifrado: '500000',
        },
      ]),
    },
    adiantamentoFolha: {
      aggregate: jest.fn(() => ({ _sum: { valor: null } })),
    },
    descontoFolha: { findMany: jest.fn(() => []) },
    folhaVerba: {
      deleteMany: jest.fn(() => ({ count: 0 })),
      createMany: jest.fn(({ data }: { data: object[] }) => {
        verbaCriadA.push(...data);
        return { count: data.length };
      }),
    },
    folhaLinha: {
      deleteMany: jest.fn(() => ({ count: 0 })),
      createManyAndReturn: jest.fn(({ data }: { data: object[] }) => {
        linhaCriada.push(...data);
        return data.map((linha) => ({
          id: `linha-${(linha as { vinculoId: string }).vinculoId}`,
          vinculoId: (linha as { vinculoId: string }).vinculoId,
        }));
      }),
      findMany: jest.fn(() => []),
    },
    competenciaFolha: {
      update: jest.fn(() => ({})),
      findFirst: jest.fn(() => ({
        id: 'competencia',
        estado: 'CALCULADA',
      })),
    },
  };
  const pessoas = {
    decifrarNome: (_e: string, _p: string, valor: string) => `nome:${valor}`,
  };
  const servico = new CalculoService(
    auditoria,
    criptografia as never,
    competencias as never,
    convencoes as never,
    tabelasSvc,
    ponto as never,
    () => calculadaEm,
    pessoas as never,
  );
  const txSimulada = tx as unknown as Prisma.TransactionClient;
  return {
    servico,
    ponto,
    tx: txSimulada,
    auditoria,
    linhas: linhaCriada,
    verbas: verbaCriadA,
    txForte: tx,
  };
}

describe('CalculoService.calcular', () => {
  it('recusa competencia ABERTA sem gravar nada', async () => {
    const { servico, tx, txForte, linhas } = ambiente({ estado: 'ABERTA' });
    await expect(servico.calcular(tx, ator, 'competencia')).rejects.toThrow(
      'transicao invalida',
    );
    expect(txForte.folhaLinha.createManyAndReturn).not.toHaveBeenCalled();
    expect(txForte.competenciaFolha.update).not.toHaveBeenCalled();
    expect(linhas).toHaveLength(0);
  });

  it('bloqueia snapshot com pendencia e nao escreve', async () => {
    const pendente = {
      vinculoId: 'a',
      dados: { ...snapshotDe('a'), pendencias: ['ferias'] },
    };
    const { servico, tx, txForte } = ambiente({ consolidados: [pendente] });
    await expect(servico.calcular(tx, ator, 'competencia')).rejects.toThrow(
      'snapshot de folha com pendencias',
    );
    expect(txForte.folhaLinha.deleteMany).not.toHaveBeenCalled();
  });

  it('sem tabela da competencia: 422 e nada gravado', async () => {
    const { servico, tx, txForte } = ambiente({ semTabela: true });
    await expect(servico.calcular(tx, ator, 'competencia')).rejects.toThrow(
      'A tabela legal desta competencia ainda nao foi carregada. Fale com o suporte.',
    );
    expect(txForte.folhaLinha.deleteMany).not.toHaveBeenCalled();
  });

  it('compoe as duas linhas com o golden do motor e grava verbas com tratamento', async () => {
    const { servico, tx, linhas, verbas } = ambiente();
    const recibo = await servico.calcular(tx, ator, 'competencia');
    expect(recibo).toEqual({ linhas: 2, recalculei: false });

    // Golden: salario 500000, INSS 1000bps = 50000, IRRF 2000bps sobre 450000 = 90000.
    expect(linhas).toEqual([
      {
        escritorioId: 'escritorio',
        empresaClienteId: 'empresa',
        competenciaId: 'competencia',
        vinculoId: 'a',
        liquido: 360_000,
        baseInss: 500_000,
        baseIrrf: 500_000,
        baseFgts: 500_000,
        avisos: [],
        calculadaEm,
      },
      expect.objectContaining({ vinculoId: 'b', liquido: 360_000 }),
    ]);
    expect(
      verbas.filter((v) => (v as { codigo: string }).codigo === 'SALARIO_BASE'),
    ).toHaveLength(2);
    expect(verbas).toEqual(
      expect.arrayContaining([
        {
          escritorioId: 'escritorio',
          linhaId: 'linha-a',
          codigo: 'SALARIO_BASE',
          evento: 'PROVENTO',
          valor: 500_000,
          base: null,
          origens: [],
          tratamento: {
            tributavelInss: true,
            tributavelIrrf: true,
            baseFgts: true,
            indenizavel: false,
            compensavel: false,
          },
        },
        {
          escritorioId: 'escritorio',
          linhaId: 'linha-a',
          codigo: 'INSS',
          evento: 'DEDUCAO',
          valor: 50_000,
          base: null,
          origens: [],
          tratamento: {
            tributavelInss: false,
            tributavelIrrf: false,
            baseFgts: false,
            indenizavel: false,
            compensavel: false,
          },
        },
      ]),
    );
  });

  it('recalcular em CALCULADA substitui, audita e avisa que recompôs', async () => {
    const { servico, tx, txForte, auditoria, linhas } = ambiente({
      estado: 'CALCULADA',
    });
    const recibo = await servico.calcular(tx, ator, 'competencia');
    expect(recibo).toEqual({ linhas: 2, recalculei: true });
    expect(txForte.folhaVerba.deleteMany).toHaveBeenCalledWith({
      where: {
        escritorioId: 'escritorio',
        linha: { competenciaId: 'competencia' },
      },
    });
    expect(txForte.folhaLinha.deleteMany).toHaveBeenCalledWith({
      where: { escritorioId: 'escritorio', competenciaId: 'competencia' },
    });
    expect(linhas).toHaveLength(2);
    expect(auditoria.registrar).toHaveBeenCalledWith(
      tx,
      ator,
      'REGISTROU',
      'CompetenciaFolha',
      'competencia',
    );
    expect(auditoria.registrar).toHaveBeenCalledWith(
      tx,
      ator,
      'REGISTROU',
      'FolhaLinha',
    );
  });

  it('competencia sem consolidados vira CALCULADA com zero linhas', async () => {
    const { servico, tx, txForte, auditoria } = ambiente({
      consolidados: [],
    });
    expect(await servico.calcular(tx, ator, 'competencia')).toEqual({
      linhas: 0,
      recalculei: false,
    });
    expect(txForte.competenciaFolha.update).toHaveBeenCalledWith({
      where: { id: 'competencia', escritorioId: 'escritorio' },
      data: { estado: 'CALCULADA' },
    });
    expect(
      auditoria.registrar.mock.calls.some(
        ([, , , recurso]) => recurso === 'FolhaLinha',
      ),
    ).toBe(false);
  });

  it('erro de regra do motor vira 422 com mensagem da regra', async () => {
    const { servico, tx, txForte } = ambiente();
    txForte.salarioVigencia.findMany.mockResolvedValue([]);
    await expect(servico.calcular(tx, ator, 'competencia')).rejects.toThrow(
      'vinculo sem salario na competencia',
    );
  });
});

describe('CalculoService.listar', () => {
  it('audita LEU e devolve as linhas gravadas', async () => {
    const { servico, tx, txForte, auditoria } = ambiente();
    txForte.folhaLinha.findMany.mockResolvedValue([
      {
        id: 'linha-a',
        vinculoId: 'a',
        empresaClienteId: 'empresa',
        liquido: 441_000,
        baseInss: 500_000,
        baseIrrf: 500_000,
        baseFgts: 500_000,
        avisos: [],
        calculadaEm,
        vinculo: { cargo: 'Padeiro', pessoa: { id: 'p1', nome: 'cifrado' } },
        verbas: [],
      },
    ]);
    const lista = await servico.listar(tx, ator, 'competencia');
    expect(lista.estado).toBe('CALCULADA');
    expect(lista.linhas).toHaveLength(1);
    expect(lista.linhas[0]).toMatchObject({
      vinculoId: 'a',
      pessoa: { nome: 'nome:cifrado', cargo: 'Padeiro' },
    });
    expect(lista.linhas[0]).not.toHaveProperty('vinculo');
    expect(auditoria.registrar).toHaveBeenCalledWith(
      tx,
      ator,
      'LEU',
      'FolhaLinha',
    );
  });

  it('competencia inexistente ou de outro escritorio: 404', async () => {
    const { servico, tx, txForte } = ambiente();
    txForte.competenciaFolha.findFirst.mockResolvedValue(null);
    await expect(servico.listar(tx, ator, 'competencia')).rejects.toThrow(
      'competencia nao encontrada',
    );
  });
});

// Property tests do plano (task 10, step 1): as invariants do motor sobre a orquestracao.
function mulberry32(semente: number): () => number {
  let a = semente >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

function entradaSintetica(indice: number, rnd: () => number): EntradaLinha {
  const salario = 100_000 + Math.floor(rnd() * 19_900_000);
  const horas = diasUteis.length * 480;
  const he50 = Math.floor(rnd() * 2_400);
  const he100 = Math.floor(rnd() * 1_200);
  return {
    competencia: { ano: 2026, mes: 3 },
    consolidado: {
      ...snapshotZerado(`v-${indice}`),
      diasUteisMes: diasUteis.length,
      diasUteisTrabalhados: diasUteis.length,
      diasRepousoMes: 9,
      horasTrabalhadasMinutos: horas,
      minutosHe50: he50,
      minutosHe100: he100,
      minutosNoturnos: Math.floor(rnd() * 3_000),
      faltasInjustificadas: Math.floor(rnd() * 3),
    },
    calendario: {
      diasUteisDaCompetencia: diasUteis,
      admissao: '2025-01-01',
      desligamento: null,
    },
    salarioVigente: [
      {
        valor: salario,
        desde: '2025-01-01',
        ate: null,
        diasComVigor: diasUteis.length,
      },
    ],
    mestre: {
      minutosMensais: 13_200,
      adicionalHe50Bps: 5_000,
      adicionalHe100Bps: 10_000,
      adicionalNoturnoBps: 2_000,
      horaNoturnaMinutos: 53,
      insalubridadeBps: null,
      periculosidadeBps: null,
      pencao:
        indice % 3 === 0
          ? { tipo: 'FIXO', valorCentavos: 50_000 }
          : indice % 3 === 1
            ? { tipo: 'PERCENTUAL', percentualBps: 1_500 }
            : null,
      vtValorCentavos: indice % 4 === 0 ? 60_000 : null,
      beneficioValorCentavos: indice % 5 === 0 ? 80_000 : null,
    },
    tabelas,
    convenio: null,
    adiantamentosCentavos: indice % 7 === 0 ? 100_000 : 0,
    dependentes: Array.from({ length: Math.floor(rnd() * 4) }, (_, i) => ({
      tipo:
        i === 0 && indice % 2 === 0
          ? ('SALARIO_FAMILIA' as const)
          : ('IRRF' as const),
    })),
  };
}

describe('propriedades da composicao (1000 linhas sinteticas)', () => {
  const tetoInss = inssDe(tabelas.inss.teto, tabelas.inss);
  it.each(Array.from({ length: 1_000 }, (_, i) => [i] as const))(
    'linha %i compoe consistente',
    (indice) => {
      const entrada = entradaSintetica(indice, mulberry32(indice + 1));
      const linha = comporLinha(entrada);
      expect(linha.liquido).toBe(linha.proventos - linha.deducoes);
      const inss = linha.verbas.find((v) => v.codigo === 'INSS');
      expect(inss === undefined || inss.valor <= tetoInss).toBe(true);
      for (const verba of linha.verbas) {
        expect(Number.isSafeInteger(verba.valor)).toBe(true);
        expect(verba.valor).toBeGreaterThanOrEqual(0);
        expect(verba.evento === 'DEDUCAO' || verba.evento === 'PROVENTO').toBe(
          true,
        );
      }
      expect(
        comporLinha(entradaSintetica(indice, mulberry32(indice + 1))),
      ).toEqual(linha);
    },
  );
});

it('consulta dependentes entre os limites civis inclusivos da competência', async () => {
  const { servico, tx, txForte } = ambiente({
    dependentes: [
      {
        desde: new Date('2026-03-01T00:00:00Z'),
        ate: new Date('2026-03-31T00:00:00Z'),
        paraIrrf: true,
        paraSalarioFamilia: false,
      },
    ],
  });
  await servico.calcular(tx, ator, 'competencia');
  const filtroDeDependentes: unknown = expect.objectContaining({
    where: {
      escritorioId: ator.escritorioId,
      desde: { lte: new Date('2026-03-31T00:00:00Z') },
      OR: [{ ate: null }, { ate: { gte: new Date('2026-03-01T00:00:00Z') } }],
    },
  });
  const selecao: unknown = expect.objectContaining({
    dependentes: filtroDeDependentes,
  });
  expect(txForte.mestreFolha.findFirst).toHaveBeenCalledWith(
    expect.objectContaining({ select: selecao }),
  );
});

it.each([
  ['2026-03-02', null],
  ['2026-03-01', '2026-03-30'],
] as const)(
  'bloqueia dependente com vigência parcial %s–%s sem substituir a folha',
  async (desde, ate) => {
    const { servico, tx, txForte } = ambiente({
      dependentes: [
        {
          desde: new Date(`${desde}T00:00:00Z`),
          ate: ate && new Date(`${ate}T00:00:00Z`),
          paraIrrf: true,
          paraSalarioFamilia: false,
        },
      ],
    });
    await expect(servico.calcular(tx, ator, 'competencia')).rejects.toThrow(
      'dependente com vigencia parcial na competencia',
    );
    expect(txForte.folhaLinha.deleteMany).not.toHaveBeenCalled();
  },
);

it.each([
  [null, 5_682, 1_515],
  [calculadaEm, 3_409, 4_545],
] as const)(
  'aplica limite em snapshot legado automático e preserva buckets corrigidos (%s)',
  async (corrigidoEm, he50, he100) => {
    const { servico, tx, verbas } = ambiente({
      consolidados: [
        {
          vinculoId: 'a',
          corrigidoEm,
          dados: snapshotDe('a', {
            minutosHe50: 60,
            minutosHe100: 60,
            horasTrabalhadasMinutos: 120,
          }),
        },
      ],
      convenio: {
        id: 'convencao',
        nome: 'CCT',
        de: '2026-03-01',
        ate: null,
        parametros: { limiteHeMensalMinutos: 100 },
      },
    });
    await servico.calcular(tx, ator, 'competencia');
    expect(verbas).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ codigo: 'HE50', valor: he50 }),
        expect.objectContaining({ codigo: 'HE100', valor: he100 }),
      ]),
    );
  },
);

describe('origens da verba (informativas)', () => {
  it('consulta as ausencias uma vez para o lote, nao uma por vinculo', async () => {
    const { servico, tx, ponto } = ambiente();
    await servico.calcular(tx, ator, 'competencia');
    expect(ponto.carregarAusencias).toHaveBeenCalledTimes(1);
  });

  it('falha ao montar origens: calculo segue com os mesmos valores e origens NULL', async () => {
    const espiao = jest
      .spyOn(origensVerba, 'origensDaVerba')
      .mockImplementation(() => {
        throw new Error('falha de montagem');
      });
    try {
      const { servico, tx, linhas, verbas } = ambiente();
      const recibo = await servico.calcular(tx, ator, 'competencia');
      expect(recibo).toEqual({ linhas: 2, recalculei: false });
      expect(linhas.find((l) => l.vinculoId === 'a')).toMatchObject({
        liquido: 360_000,
      });
      expect(verbas.length).toBeGreaterThan(0);
      expect(verbas.every((v) => v.origens === Prisma.DbNull)).toBe(true);
    } finally {
      espiao.mockRestore();
    }
  });
});
