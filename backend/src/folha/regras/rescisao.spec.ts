import { geradorInteiro } from './gerador-de-cenarios';
import type { MestreDeducoes, MestreParametros } from './motor';
import {
  calcularRescisao,
  type EntradaRescisao,
  MENSAGEM_ADICIONAL_NA_RESCISAO,
  MENSAGEM_PENSAO_NA_RESCISAO,
} from './rescisao';
import type { TabelasResolvidas } from './tabelas';
import type { CodigoVerba } from './verbas';

type EntradaCompleta = EntradaRescisao & {
  mestre: MestreParametros & MestreDeducoes;
  tabelas: TabelasResolvidas;
  dependentes: { tipo: 'IRRF' | 'SALARIO_FAMILIA' }[];
};

const MESTRE: MestreParametros & MestreDeducoes = {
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
};

const TABELAS: TabelasResolvidas = {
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

// Desligamento em setembro: 8 meses cheios + 15 dias de setembro = 9 avos.
const MESES_DO_ANO = [30, 30, 30, 30, 30, 30, 30, 30, 15, 0, 0, 0];

function meses(diasPorMes = MESES_DO_ANO, variaveis: number | null = 0) {
  return diasPorMes.map((diasDeVinculo, indice) => ({
    mes: indice + 1,
    diasDeVinculo,
    salarioCentavos: 300_000,
    variaveisCentavos: variaveis,
  }));
}

function entrada(sobrescrito: Partial<EntradaCompleta> = {}): EntradaCompleta {
  return {
    tipo: 'SEM_JUSTA_CAUSA',
    aviso: 'INDENIZADO',
    salarioCentavos: 300_000,
    saldoSalariosDias: 15,
    anosCompletosDeVinculo: 1,
    feriasVencidasDias: 30,
    feriasVencidasForaDoConcessivo: false,
    avosFeriasProporcionais: 4,
    saldoFgtsCentavos: 500_000,
    meses: meses(),
    mestre: MESTRE,
    tabelas: TABELAS,
    dependentes: [],
    ...sobrescrito,
  };
}

function valorDe(
  resultado: ReturnType<typeof calcularRescisao>,
  codigo: CodigoVerba,
): number {
  return resultado.verbas
    .filter((verba) => verba.codigo === codigo)
    .reduce((total, verba) => total + verba.valor, 0);
}

describe('calcularRescisao: sem justa causa com aviso indenizado de 33 dias', () => {
  const resultado = calcularRescisao(entrada());

  it('projeta 1 avo de 13o e de ferias pelo aviso: 9 + 1 = 10 avos de 13o = 2.500,00', () => {
    expect(valorDe(resultado, 'DECIMO_PROPORCIONAL')).toBe(250_000);
  });

  it('aviso indenizado: 3.000,00 / 30 x 33 dias = 3.300,00', () => {
    expect(valorDe(resultado, 'AVISO_INDENIZADO')).toBe(330_000);
  });

  it('ferias vencidas: 3.000,00 + terco = 4.000,00', () => {
    expect(valorDe(resultado, 'FERIAS_VENCIDAS')).toBe(400_000);
  });

  it('ferias proporcionais: (4 + 1) avos x 3.000,00 x 4 / 36 = 1.666,67', () => {
    expect(valorDe(resultado, 'FERIAS_PROPORCIONAIS')).toBe(166_667);
  });

  it('saldo de salario: 3.000,00 / 30 x 15 dias = 1.500,00', () => {
    expect(valorDe(resultado, 'SALDO_SALARIO')).toBe(150_000);
  });

  it('multa FGTS 40% sobre saldo informado 5.000,00 + base 4.000,00 (saldo 1.500,00 + 13o 2.500,00) = 3.600,00', () => {
    expect(valorDe(resultado, 'MULTA_FGTS40')).toBe(360_000);
  });

  it('impostos separados: INSS e IRRF do saldo; INSS e IRRF do 13o com base propria', () => {
    expect(valorDe(resultado, 'INSS')).toBe(15_000);
    expect(valorDe(resultado, 'IRRF')).toBe(22_000);
    expect(valorDe(resultado, 'DECIMO_INSS')).toBe(25_000);
    expect(valorDe(resultado, 'DECIMO_IRRF')).toBe(42_000);
  });

  it('totais: proventos 16.566,67; deducoes 1.040,00; liquido 15.526,67', () => {
    expect(resultado.proventos).toBe(1_656_667);
    expect(resultado.deducoes).toBe(104_000);
    expect(resultado.liquido).toBe(1_552_667);
  });
});

describe('calcularRescisao: sem justa causa com aviso trabalhado', () => {
  const resultado = calcularRescisao(entrada({ aviso: 'TRABALHADO' }));

  it('nao projeta aviso: 13o com 9 avos = 2.250,00 e sem aviso indenizado', () => {
    expect(valorDe(resultado, 'DECIMO_PROPORCIONAL')).toBe(225_000);
    expect(valorDe(resultado, 'AVISO_INDENIZADO')).toBe(0);
  });

  it('ferias proporcionais com 4 avos: 3.000,00 x 4 x 4 / 36 = 1.333,33', () => {
    expect(valorDe(resultado, 'FERIAS_PROPORCIONAIS')).toBe(133_333);
  });

  it('multa sobre saldo 5.000,00 + base 3.750,00 = 3.500,00', () => {
    expect(valorDe(resultado, 'MULTA_FGTS40')).toBe(350_000);
  });
});

describe('calcularRescisao: justa causa', () => {
  const resultado = calcularRescisao(
    entrada({ tipo: 'JUSTA_CAUSA', aviso: 'NINGUEM' }),
  );

  it('perde 13o e ferias proporcionais, sem multa e sem aviso', () => {
    expect(valorDe(resultado, 'DECIMO_PROPORCIONAL')).toBe(0);
    expect(valorDe(resultado, 'FERIAS_PROPORCIONAIS')).toBe(0);
    expect(valorDe(resultado, 'MULTA_FGTS40')).toBe(0);
    expect(valorDe(resultado, 'AVISO_INDENIZADO')).toBe(0);
  });

  it('mantem saldo de salario e ferias vencidas com terco: liquido 5.130,00', () => {
    expect(valorDe(resultado, 'SALDO_SALARIO')).toBe(150_000);
    expect(valorDe(resultado, 'FERIAS_VENCIDAS')).toBe(400_000);
    expect(resultado.proventos).toBe(550_000);
    expect(resultado.deducoes).toBe(37_000);
    expect(resultado.liquido).toBe(513_000);
  });
});

describe('calcularRescisao: pedido de demissao', () => {
  it('aviso cumprido: 13o e ferias proporcionais, sem multa e sem desconto: liquido 8.118,33', () => {
    const resultado = calcularRescisao(
      entrada({ tipo: 'PEDIDO', aviso: 'TRABALHADO' }),
    );
    expect(valorDe(resultado, 'DECIMO_PROPORCIONAL')).toBe(225_000);
    expect(valorDe(resultado, 'FERIAS_PROPORCIONAIS')).toBe(133_333);
    expect(valorDe(resultado, 'MULTA_FGTS40')).toBe(0);
    expect(valorDe(resultado, 'AVISO_DESCONTADO')).toBe(0);
    expect(resultado.proventos).toBe(908_333);
    expect(resultado.deducoes).toBe(96_500);
    expect(resultado.liquido).toBe(811_833);
  });

  it('aviso nao cumprido (NINGUEM): desconta 30 dias de salario como deducao: liquido 5.118,33', () => {
    const resultado = calcularRescisao(
      entrada({ tipo: 'PEDIDO', aviso: 'NINGUEM' }),
    );
    expect(valorDe(resultado, 'AVISO_DESCONTADO')).toBe(300_000);
    expect(resultado.deducoes).toBe(396_500);
    expect(resultado.liquido).toBe(511_833);
  });
});

describe('calcularRescisao: bloqueios', () => {
  it('acordo fica bloqueado ate definicao do contador', () => {
    expect(() =>
      calcularRescisao(entrada({ tipo: 'ACORDO' as never })),
    ).toThrow('rescisao por acordo depende de definicao do contador');
  });

  it('ferias vencidas fora do periodo concessivo ficam bloqueadas, sem calculo em dobro', () => {
    expect(() =>
      calcularRescisao(entrada({ feriasVencidasForaDoConcessivo: true })),
    ).toThrow(
      'ferias vencidas fora do periodo concessivo dependem de definicao do contador',
    );
  });

  it.each([
    ['SEM_JUSTA_CAUSA', 'NINGUEM'],
    ['PEDIDO', 'INDENIZADO'],
    ['JUSTA_CAUSA', 'INDENIZADO'],
    ['JUSTA_CAUSA', 'TRABALHADO'],
  ])('combinacao %s com aviso %s e invalida', (tipo, aviso) => {
    expect(() =>
      calcularRescisao(
        entrada({
          tipo: tipo as EntradaRescisao['tipo'],
          aviso: aviso as EntradaRescisao['aviso'],
        }),
      ),
    ).toThrow('combinacao de aviso e rescisao invalida');
  });

  it('insalubridade na rescisao fica bloqueada', () => {
    expect(() =>
      calcularRescisao(
        entrada({ mestre: { ...MESTRE, insalubridadeBps: 2_000 } }),
      ),
    ).toThrow(MENSAGEM_ADICIONAL_NA_RESCISAO);
  });

  it('periculosidade na rescisao fica bloqueada', () => {
    expect(() =>
      calcularRescisao(
        entrada({ mestre: { ...MESTRE, periculosidadeBps: 3_000 } }),
      ),
    ).toThrow(MENSAGEM_ADICIONAL_NA_RESCISAO);
  });

  it('pensao na rescisao fica bloqueada ate definicao do contador', () => {
    expect(() =>
      calcularRescisao(
        entrada({
          mestre: {
            ...MESTRE,
            pencao: { tipo: 'FIXO', valorCentavos: 50_000 },
          },
        }),
      ),
    ).toThrow(MENSAGEM_PENSAO_NA_RESCISAO);
  });

  it('mes com variaveis sem dado bloqueia o 13o, com erro estavel', () => {
    expect(() =>
      calcularRescisao(entrada({ meses: meses(MESES_DO_ANO, null) })),
    ).toThrow('decimo com meses sem dado de variaveis');
  });
});

describe('calcularRescisao: limites', () => {
  it('aviso maximo de 90 dias: 25 anos viram 90 dias (9.000,00 de aviso) e 3 avos projetados', () => {
    const resultado = calcularRescisao(entrada({ anosCompletosDeVinculo: 25 }));
    expect(valorDe(resultado, 'AVISO_INDENIZADO')).toBe(900_000);
    expect(valorDe(resultado, 'DECIMO_PROPORCIONAL')).toBe(300_000);
  });

  it('base zero: nenhuma verba e liquido zero', () => {
    const resultado = calcularRescisao(
      entrada({
        tipo: 'PEDIDO',
        aviso: 'TRABALHADO',
        salarioCentavos: 0,
        saldoSalariosDias: 0,
        feriasVencidasDias: 0,
        avosFeriasProporcionais: 0,
        saldoFgtsCentavos: 0,
        meses: meses(MESES_DO_ANO, 0).map((mes) => ({
          ...mes,
          salarioCentavos: 0,
        })),
      }),
    );
    expect(resultado.verbas).toEqual([]);
    expect(resultado.liquido).toBe(0);
  });

  it('desligamento no ultimo dia: 12 meses ate o 31 de dezembro dao 12 avos de 13o', () => {
    const resultado = calcularRescisao(
      entrada({
        tipo: 'PEDIDO',
        aviso: 'TRABALHADO',
        meses: meses(new Array<number>(12).fill(31)),
      }),
    );
    expect(valorDe(resultado, 'DECIMO_PROPORCIONAL')).toBe(300_000);
  });
});

describe('calcularRescisao: invariantes em 300 cenarios', () => {
  const combinacoes: [EntradaRescisao['tipo'], EntradaRescisao['aviso']][] = [
    ['SEM_JUSTA_CAUSA', 'TRABALHADO'],
    ['SEM_JUSTA_CAUSA', 'INDENIZADO'],
    ['PEDIDO', 'TRABALHADO'],
    ['PEDIDO', 'NINGUEM'],
    ['JUSTA_CAUSA', 'NINGUEM'],
  ];

  function cenario(sortear: (maximo: number) => number): EntradaCompleta {
    const [tipo, aviso] = combinacoes[sortear(combinacoes.length - 1)];
    const diasPorMes = Array.from({ length: 12 }, () => sortear(31));
    diasPorMes[11] = Math.max(1, diasPorMes[11]);
    return entrada({
      tipo,
      aviso,
      salarioCentavos: sortear(1_000_000),
      saldoSalariosDias: sortear(30),
      anosCompletosDeVinculo: sortear(30),
      feriasVencidasDias: sortear(30),
      avosFeriasProporcionais: sortear(12),
      saldoFgtsCentavos: sortear(5_000_000),
      meses: diasPorMes.map((diasDeVinculo, indice) => ({
        mes: indice + 1,
        diasDeVinculo,
        salarioCentavos: sortear(1_000_000),
        variaveisCentavos: sortear(100_000),
      })),
    });
  }

  it('liquido = proventos - deducoes, multa exata, teto do INSS e justa causa sem 13o', () => {
    const sortear = geradorInteiro(20261209);
    for (let i = 0; i < 300; i++) {
      const entradaDoCenario = cenario(sortear);
      const resultado = calcularRescisao(entradaDoCenario);
      expect(resultado.liquido).toBe(resultado.proventos - resultado.deducoes);
      expect(
        resultado.verbas
          .filter((verba) => verba.evento === 'PROVENTO')
          .every((verba) => verba.valor >= 0),
      ).toBe(true);
      expect(valorDe(resultado, 'DECIMO_INSS')).toBeLessThanOrEqual(80_000);
      const baseFgts =
        valorDe(resultado, 'SALDO_SALARIO') +
        valorDe(resultado, 'DECIMO_PROPORCIONAL');
      const multaEsperada =
        entradaDoCenario.tipo === 'SEM_JUSTA_CAUSA'
          ? Math.floor(
              ((entradaDoCenario.saldoFgtsCentavos + baseFgts) * 40 + 50) / 100,
            )
          : 0;
      expect(valorDe(resultado, 'MULTA_FGTS40')).toBe(multaEsperada);
      if (entradaDoCenario.tipo === 'JUSTA_CAUSA') {
        expect(valorDe(resultado, 'DECIMO_PROPORCIONAL')).toBe(0);
        expect(valorDe(resultado, 'FERIAS_PROPORCIONAIS')).toBe(0);
      }
      expect(calcularRescisao(entradaDoCenario)).toEqual(resultado);
    }
  });
});
