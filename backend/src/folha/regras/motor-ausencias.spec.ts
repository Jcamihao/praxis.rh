import { diaDaSemana, diasDoIntervalo } from '../../ponto/regras/dias';
import { comporLinha } from './deducoes';
import { AVISO_FERIAS_PERDIDAS } from './ferias-calc';
import { apurarProventos, calcularProventos, type EntradaLinha } from './motor';
import type { SnapshotConsolidado } from './entrada';
import type { VerbaCalculada } from './verbas';

// Abril/2026: 22 dias uteis (1-3, 6-10, 13-17, 20-24, 27-30) e 4 domingos (5, 12, 19, 26).
// Maio/2026: 21 dias uteis e 5 domingos (3, 10, 17, 24, 31).
const diasUteisDe = (de: string, ate: string) =>
  diasDoIntervalo(de, ate).filter(
    (dia) => diaDaSemana(dia) >= 1 && diaDaSemana(dia) <= 5,
  );
const FEVEREIRO = { de: '2026-02-01', ate: '2026-02-28' };
const ABRIL = { de: '2026-04-01', ate: '2026-04-30' };
const MAIO = { de: '2026-05-01', ate: '2026-05-31' };
const PERIODO_DO_MES: Record<number, { de: string; ate: string }> = {
  2: FEVEREIRO,
  4: ABRIL,
  5: MAIO,
};

function consolidado(
  overrides: Partial<SnapshotConsolidado> = {},
): SnapshotConsolidado {
  return {
    vinculoId: 'vinculo',
    horasTrabalhadasMinutos: 0,
    minutosHe50: 0,
    minutosHe100: 0,
    minutosNoturnos: 0,
    faltasInjustificadas: 0,
    faltasComAtestado: 0,
    faltasDescartadas: 0,
    atrasosMinutos: 0,
    bancoHorasMinutos: 0,
    diasRepousoMes: 4,
    diasUteisMes: 22,
    diasUteisTrabalhados: 0,
    ferias: null,
    afastamentos: [],
    ...overrides,
  };
}

function entrada(
  competencia: { ano: number; mes: number },
  dados: Partial<SnapshotConsolidado> = {},
  salario = 300_000,
): EntradaLinha {
  const periodo = PERIODO_DO_MES[competencia.mes];
  const dias = diasUteisDe(periodo.de, periodo.ate);
  return {
    competencia,
    consolidado: consolidado({
      diasUteisMes: dias.length,
      diasRepousoMes: competencia.mes === 5 ? 5 : 4,
      ...dados,
    }),
    calendario: {
      diasUteisDaCompetencia: dias,
      admissao: '2026-01-01',
      desligamento: null,
    },
    salarioVigente: [
      {
        valor: salario,
        desde: '2026-01-01',
        ate: null,
        diasComVigor: dias.length,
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
      vtValorCentavos: null,
      beneficioValorCentavos: null,
      pencao: null,
    },
    tabelas: {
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
    },
    convenio: null,
    adiantamentosCentavos: 0,
    dependentes: [],
  };
}

const abril = (dados: Partial<SnapshotConsolidado>, salario?: number) =>
  entrada({ ano: 2026, mes: 4 }, dados, salario);
const verba = (verbas: VerbaCalculada[], codigo: string) =>
  verbas.find((v) => v.codigo === codigo)?.valor;

const AUXILIO = [
  {
    categoria: 'EMPRESA_15_DIAS' as const,
    inicio: '2026-04-10',
    fim: '2026-05-04',
  },
];

describe('ferias no motor', () => {
  it('mes todo de ferias (30 dias): FERIAS 300000, TERCO 100000, base zerada', () => {
    const verbas = calcularProventos(
      abril({
        ferias: {
          abonoDias: 0,
          ausenciasPeriodoAquisitivo: 0,
          periodos: [{ inicio: '2026-04-01', fim: '2026-04-30' }],
        },
      }),
    );
    expect(verbas).toEqual([
      { codigo: 'SALARIO_BASE', evento: 'PROVENTO', valor: 0 },
      { codigo: 'FERIAS', evento: 'PROVENTO', valor: 300_000 },
      { codigo: 'TERCO_FERIAS', evento: 'PROVENTO', valor: 100_000 },
    ]);
  });

  it('24 dias com 6 faltas: FERIAS 240000, TERCO 80000, base 60000 (6 dias corridos); soma fecha 300000', () => {
    // base: 300000 x (30 - 24) / 30 = 60000 (D1: dias corridos sem ferias e afastamento)
    const verbas = calcularProventos(
      abril({
        ferias: {
          abonoDias: 0,
          ausenciasPeriodoAquisitivo: 6,
          periodos: [{ inicio: '2026-04-01', fim: '2026-04-24' }],
        },
      }),
    );
    expect(verba(verbas, 'SALARIO_BASE')).toBe(60_000);
    expect(verba(verbas, 'FERIAS')).toBe(240_000);
    expect(verba(verbas, 'TERCO_FERIAS')).toBe(80_000);
    expect(verba(verbas, 'SALARIO_BASE')! + verba(verbas, 'FERIAS')!).toBe(
      300_000,
    );
  });

  it('abono de 10 dias: ABONO 133333 (salario/30 x 10 + 1/3); base 100000 (10 dias corridos); base + FERIAS fecha 300000', () => {
    // base: 300000 x (30 - 20) / 30 = 100000 (ferias de 1 a 20/04)
    const verbas = calcularProventos(
      abril({
        ferias: {
          abonoDias: 10,
          ausenciasPeriodoAquisitivo: 0,
          periodos: [{ inicio: '2026-04-01', fim: '2026-04-20' }],
        },
      }),
    );
    expect(verba(verbas, 'SALARIO_BASE')).toBe(100_000);
    expect(verba(verbas, 'FERIAS')).toBe(200_000);
    expect(verba(verbas, 'SALARIO_BASE')! + verba(verbas, 'FERIAS')!).toBe(
      300_000,
    );
    expect(verba(verbas, 'TERCO_FERIAS')).toBe(66_667);
    expect(verba(verbas, 'ABONO_FERIAS')).toBe(133_333);
  });

  it('perda do direito (33 faltas): nenhuma verba de ferias e aviso', () => {
    const e = abril({
      ferias: {
        abonoDias: 0,
        ausenciasPeriodoAquisitivo: 33,
        periodos: [{ inicio: '2026-04-01', fim: '2026-04-05' }],
      },
    });
    const { verbas, avisos } = apurarProventos(e);
    expect(verbas.map((v) => v.codigo)).toEqual(['SALARIO_BASE']);
    expect(avisos).toEqual([AVISO_FERIAS_PERDIDAS]);
  });

  it('ferias e afastamento no mesmo mes: afastamento tem precedencia (FERIAS so 1 a 5/04)', () => {
    const verbas = calcularProventos(
      abril({
        ferias: {
          abonoDias: 0,
          ausenciasPeriodoAquisitivo: 0,
          periodos: [{ inicio: '2026-04-01', fim: '2026-04-10' }],
        },
        afastamentos: [
          {
            categoria: 'EMPRESA_15_DIAS',
            inicio: '2026-04-06',
            fim: '2026-04-30',
          },
        ],
      }),
    );
    expect(verba(verbas, 'FERIAS')).toBe(50_000);
    expect(verba(verbas, 'TERCO_FERIAS')).toBe(16_667);
    expect(verba(verbas, 'AFASTAMENTO_EMPRESA')).toBe(150_000);
    expect(verba(verbas, 'SALARIO_BASE')).toBe(0);
  });
});

describe('afastamento no motor', () => {
  it('auxilio-doenca iniciado em 10/04: 15 dias da empresa (150000), base 90000 (9 dias corridos), 6 do INSS sem verba', () => {
    // base: 300000 x (30 - 21) / 30 = 90000; 21 dias cobertos (10 a 30/04)
    const verbas = calcularProventos(abril({ afastamentos: AUXILIO }));
    expect(verba(verbas, 'AFASTAMENTO_EMPRESA')).toBe(150_000);
    expect(verba(verbas, 'SALARIO_BASE')).toBe(90_000);
    expect(
      verba(verbas, 'SALARIO_BASE')! + verba(verbas, 'AFASTAMENTO_EMPRESA')!,
    ).toBe(240_000);
  });

  it('mesmo afastamento em maio: sem dia da empresa (so INSS); base 260000 (26 dias corridos, 4 cobertos)', () => {
    // base: 300000 x (30 - 4) / 30 = 260000 (mes de 31 dias limitado a 30)
    const verbas = calcularProventos(
      entrada({ ano: 2026, mes: 5 }, { afastamentos: AUXILIO }),
    );
    expect(verba(verbas, 'AFASTAMENTO_EMPRESA')).toBeUndefined();
    expect(verba(verbas, 'SALARIO_BASE')).toBe(260_000);
  });

  it('maternidade iniciada em 15/04: base 140000 (14 dias corridos), SALARIO_MATERNIDADE 160000 (16 dias)', () => {
    // base: 300000 x (30 - 16) / 30 = 140000; maternidade 15 a 30/04 = 16 dias
    const verbas = calcularProventos(
      abril({
        afastamentos: [
          {
            categoria: 'MATERNIDADE_EMPRESA',
            inicio: '2026-04-15',
            fim: '2026-08-12',
          },
        ],
      }),
    );
    expect(verba(verbas, 'SALARIO_BASE')).toBe(140_000);
    expect(verba(verbas, 'SALARIO_MATERNIDADE')).toBe(160_000);
  });

  it('SALARIO_MATERNIDADE e compensavel: aviso no recolhimento', () => {
    const { avisos } = comporLinha(
      abril({
        afastamentos: [
          {
            categoria: 'MATERNIDADE_EMPRESA',
            inicio: '2026-04-15',
            fim: '2026-08-12',
          },
        ],
      }),
    );
    expect(avisos).toContain('salario-maternidade compensavel no recolhimento');
  });

  it('falta descartada por afastamento gera aviso', () => {
    const { avisos } = comporLinha(
      abril({ faltasDescartadas: 1, afastamentos: AUXILIO }),
    );
    expect(avisos).toContain('falta descartada por ferias ou afastamento');
  });
});

describe('DSR sobre horas extras no motor', () => {
  it('800 min de HE50 em abril: HE50 27273 e DSR_HE 4959', () => {
    // 300000 x 800 x 15000 / (13200 x 10000) = 27272.7 -> 27273; 27273 x 4 / 22 = 4958.7 -> 4959
    const verbas = calcularProventos(
      abril({ horasTrabalhadasMinutos: 800, minutosHe50: 800 }),
    );
    expect(verba(verbas, 'HE50')).toBe(27_273);
    expect(verba(verbas, 'DSR_HE')).toBe(4_959);
  });

  it('sem hora extra nao ha DSR_HE', () => {
    expect(verba(calcularProventos(abril({})), 'DSR_HE')).toBeUndefined();
  });
});

describe('limites das fontes de ausencia', () => {
  it('snapshot com especie clinica (formato antigo) e recusado: reconsolidar a competencia', () => {
    const e = abril({});
    (e.consolidado as unknown as Record<string, unknown>).afastamentos = [
      { especie: 'AUXILIO_DOENCA', inicio: '2026-04-10', fim: '2026-04-30' },
    ];
    expect(() => apurarProventos(e)).toThrow('snapshot de folha invalido');
  });

  it('categoria fora da lista fechada e recusada no snapshot', () => {
    const e = abril({
      afastamentos: [
        {
          categoria: 'OUTRA_COISA' as never,
          inicio: '2026-04-10',
          fim: '2026-04-30',
        },
      ],
    });
    expect(() => apurarProventos(e)).toThrow('snapshot de folha invalido');
  });

  it('abono de ferias acima de 10 dias no snapshot e recusado antes do calculo', () => {
    expect(() =>
      apurarProventos(
        abril({
          ferias: {
            abonoDias: 11,
            ausenciasPeriodoAquisitivo: 0,
            periodos: [{ inicio: '2026-04-01', fim: '2026-04-20' }],
          },
        }),
      ),
    ).toThrow('snapshot de folha invalido');
  });
});

describe('limites de 30 dias pagos e soma com o salario', () => {
  it('fevereiro com ferias de 14 dias: base 160000 (16 dias, mes tratado como 30) + FERIAS 140000 fecha 300000', () => {
    const verbas = calcularProventos(
      entrada(
        { ano: 2026, mes: 2 },
        {
          ferias: {
            abonoDias: 0,
            ausenciasPeriodoAquisitivo: 0,
            periodos: [{ inicio: '2026-02-01', fim: '2026-02-14' }],
          },
        },
      ),
    );
    expect(verba(verbas, 'SALARIO_BASE')).toBe(160_000);
    expect(verba(verbas, 'FERIAS')).toBe(140_000);
    expect(verba(verbas, 'SALARIO_BASE')! + verba(verbas, 'FERIAS')!).toBe(
      300_000,
    );
  });

  it('mes de 31 dias com ferias o mes inteiro: FERIAS limitada a 30 dias (300000), base zero, aviso', () => {
    const { verbas, avisos } = apurarProventos(
      entrada(
        { ano: 2026, mes: 5 },
        {
          ferias: {
            abonoDias: 0,
            ausenciasPeriodoAquisitivo: 0,
            periodos: [{ inicio: '2026-05-01', fim: '2026-05-31' }],
          },
        },
      ),
    );
    expect(verba(verbas, 'FERIAS')).toBe(300_000);
    expect(verba(verbas, 'SALARIO_BASE')).toBe(0);
    expect(avisos).toContain(
      'dias de ferias limitados ao direito do periodo aquisitivo',
    );
  });

  it('maternidade o mes inteiro (31 dias): SALARIO_MATERNIDADE limitado a 30 dias (300000) com aviso', () => {
    const { verbas, avisos } = apurarProventos(
      entrada(
        { ano: 2026, mes: 5 },
        {
          afastamentos: [
            {
              categoria: 'MATERNIDADE_EMPRESA',
              inicio: '2026-05-01',
              fim: '2026-08-12',
            },
          ],
        },
      ),
    );
    expect(verba(verbas, 'SALARIO_MATERNIDADE')).toBe(300_000);
    expect(verba(verbas, 'SALARIO_BASE')).toBe(0);
    expect(avisos).toContain('dias pagos limitados a 30 no mes');
  });

  it('ferias de 31 dias com afastamento no ultimo dia: FERIAS limitada ao que sobra do teto (30 pagos)', () => {
    const { verbas } = apurarProventos(
      entrada(
        { ano: 2026, mes: 5 },
        {
          ferias: {
            abonoDias: 0,
            ausenciasPeriodoAquisitivo: 0,
            periodos: [{ inicio: '2026-05-01', fim: '2026-05-31' }],
          },
          afastamentos: [
            { categoria: 'EMPRESA_15_DIAS', inicio: '2026-05-31', fim: null },
          ],
        },
      ),
    );
    expect(verba(verbas, 'FERIAS')).toBe(290_000);
    expect(verba(verbas, 'AFASTAMENTO_EMPRESA')).toBe(10_000);
  });
});

describe('adicionais de risco com afastamento no mes', () => {
  it('insalubridade no mes com afastamento: bloqueio estavel (depende do contador)', () => {
    const e = abril({ afastamentos: AUXILIO });
    e.mestre.insalubridadeBps = 2_000;
    expect(() => apurarProventos(e)).toThrow(
      'adicional com afastamento no mes depende de definicao do contador',
    );
  });

  it('periculosidade no mes com afastamento: mesmo bloqueio', () => {
    const e = abril({ afastamentos: AUXILIO });
    e.mestre.periculosidadeBps = 3_000;
    expect(() => apurarProventos(e)).toThrow(
      'adicional com afastamento no mes depende de definicao do contador',
    );
  });
});

describe('VT e beneficio so nos dias trabalhados', () => {
  it('ferias de 1 a 24/04: VT so em 4 dias uteis (22 - 18 cobertos); teto de 6% do base 60000 x 4 / 22 = 655', () => {
    const e = abril({
      ferias: {
        abonoDias: 0,
        ausenciasPeriodoAquisitivo: 0,
        periodos: [{ inicio: '2026-04-01', fim: '2026-04-24' }],
      },
    });
    e.mestre.vtValorCentavos = 10_000;
    const { verbas } = comporLinha(e);
    expect(verbas.find((v) => v.codigo === 'VT')?.valor).toBe(655);
  });
});

describe('propriedades da folha com ausencias', () => {
  // Gerador deterministico (LCG em BigInt, sem passar de 2^53): mesma semente, mesmos cenarios.
  function geradorDeCenarios(semente: bigint) {
    let estado = semente;
    const proximo = (limite: number): number => {
      estado =
        (estado * 6364136223846793005n + 1442695040888963407n) % 2n ** 64n;
      return Number((estado >> 33n) % BigInt(limite));
    };
    return () => {
      const salario = 100_000 + proximo(700_000);
      const faltas = proximo(6);
      const direito = faltas <= 5 ? 30 : 24;
      const gozo = proximo(direito + 1);
      const abono = proximo(Math.min(10, Math.floor(direito / 3)) + 1);
      const ferias =
        gozo + abono > 0
          ? {
              abonoDias: abono,
              ausenciasPeriodoAquisitivo: faltas,
              periodos: [
                {
                  inicio: '2026-04-01',
                  fim: `2026-04-${String(Math.max(1, gozo)).padStart(2, '0')}`,
                },
              ],
            }
          : null;
      const afastamentos =
        proximo(3) === 0
          ? []
          : [
              {
                categoria: [
                  'EMPRESA_15_DIAS',
                  'MATERNIDADE_EMPRESA',
                  'SEM_REMUNERACAO',
                ][proximo(3)],
                inicio: `2026-04-${String(1 + proximo(28)).padStart(2, '0')}`,
                fim: '2026-04-30',
              },
            ];
      const he = proximo(3) === 0 ? 0 : proximo(801);
      return abril(
        {
          faltasInjustificadas: proximo(3),
          horasTrabalhadasMinutos: he,
          minutosHe50: he,
          ferias,
          afastamentos,
        },
        salario,
      );
    };
  }

  it('nenhuma verba de PROVENTO negativa, liquido = proventos - deducoes, e mesma entrada gera mesma saida', () => {
    const proximoCenario = geradorDeCenarios(20_261_209n);
    for (let i = 0; i < 300; i++) {
      const cenario = proximoCenario();
      const primeira = comporLinha(cenario);
      expect(
        primeira.verbas
          .filter((v) => v.evento === 'PROVENTO')
          .every((v) => v.valor >= 0),
      ).toBe(true);
      expect(primeira.liquido).toBe(primeira.proventos - primeira.deducoes);
      expect(comporLinha(cenario)).toEqual(primeira);
    }
  });
});
