import { geradorInteiro } from './gerador-de-cenarios';
import { accruedDecimo, parcelasDecimo, type MesDoAno } from './decimo';
import type { TabelasResolvidas } from './tabelas';

type TabelasDecimo = Pick<TabelasResolvidas, 'inss' | 'irrf'>;

const tabelas: TabelasDecimo = {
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
};
const tabelasComRedutor: TabelasDecimo = {
  ...tabelas,
  irrf: {
    ...tabelas.irrf,
    redutor: {
      zeraAteRendimento: 500_000,
      limiteCredito: 1_000_000,
      corteRendimento: 700_000,
      constante: 0,
      fatorPorMilhao: 0,
    },
  },
};

const SALARIO = 300_000;
const ANO_CHEIO = new Array<number>(12).fill(30);
const NOVE_AVOS = [30, 30, 30, 30, 30, 30, 30, 30, 30, 0, 0, 0];

function meses(
  diasPorMes: number[],
  variaveisPorMes: (number | null)[] = new Array<number>(12).fill(0),
): MesDoAno[] {
  return diasPorMes.map((diasDeVinculo, indice) => ({
    mes: indice + 1,
    diasDeVinculo,
    variaveisCentavos: variaveisPorMes[indice] ?? null,
  }));
}

function apurar(
  lista: MesDoAno[],
  salarioCentavos = SALARIO,
  avosProjetados = 0,
) {
  return accruedDecimo({ salarioCentavos, meses: lista, avosProjetados });
}

describe('accruedDecimo: avos', () => {
  it('conta 1 avo por mes com 15 dias ou mais de vinculo', () => {
    expect(
      apurar(meses([30, 30, 30, 30, 30, 30, 30, 30, 15, 0, 0, 0])).avos,
    ).toBe(9);
    expect(
      apurar(meses([30, 30, 30, 30, 30, 30, 30, 30, 14, 0, 0, 0])).avos,
    ).toBe(8);
  });

  it('9 avos com salario 3.000,00 e sem variaveis: 3.000,00 x 9 / 12 = 2.250,00', () => {
    expect(apurar(meses(NOVE_AVOS)).valor).toBe(225_000);
  });

  it('desligamento no ultimo dia do mes conta o mes inteiro (31 dias)', () => {
    const dezembroCom31 = [30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 31];
    expect(apurar(meses(dezembroCom31)).avos).toBe(12);
  });

  it('mes de fevereiro com 15 dias conta 1 avo', () => {
    expect(apurar(meses([0, 15, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0])).avos).toBe(1);
  });

  it('sem nenhum mes de vinculo no ano nao calcula', () => {
    expect(() => apurar(meses(new Array<number>(12).fill(0)))).toThrow(
      'decimo sem vinculo no ano',
    );
  });
});

describe('accruedDecimo: salario vigente e variaveis', () => {
  it('aumento no ano: os 12 avos usam o salario vigente na data do calculo (3.300,00)', () => {
    expect(apurar(meses(ANO_CHEIO), 330_000).valor).toBe(330_000);
  });

  it('media mensal de HE e adicionais: 12 meses de 6.000,00 = 306.000', () => {
    expect(
      apurar(meses(ANO_CHEIO, new Array<number>(12).fill(6_000))).valor,
    ).toBe(306_000);
  });

  it('media divide pelos meses com dado: 3 meses de 12.000 em 12 = 3.000 de media', () => {
    const variaveis = [12_000, 12_000, 12_000, 0, 0, 0, 0, 0, 0, 0, 0, 0];
    expect(apurar(meses(ANO_CHEIO, variaveis)).valor).toBe(303_000);
  });

  it('mes de 14 dias com variavel nao entra na media nem no divisor', () => {
    const variaveis = [60_000, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
    const dias = [14, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30];
    const resultado = apurar(meses(dias, variaveis));
    expect(resultado.avos).toBe(11);
    expect(resultado.valor).toBe(275_000);
  });

  it('mes de 14 dias sem dado nao gera pendencia', () => {
    const variaveis = [null, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
    const dias = [14, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30];
    expect(apurar(meses(dias, variaveis)).pendencias).toEqual([]);
  });

  it('mes com 15 dias ou mais sem dado vira pendencia e nao e presumido', () => {
    const variaveis = [...new Array<number>(11).fill(0), null];
    const resultado = apurar(meses(ANO_CHEIO, variaveis));
    expect(resultado.pendencias).toEqual([12]);
    expect(resultado.valor).toBe(275_000);
  });

  it('pendencia nao entra na media: 11 meses com 12.000 em 3 deles e 1 pendente = 278.000', () => {
    const variaveis = [12_000, 12_000, 12_000, 0, 0, 0, 0, 0, 0, 0, 0, null];
    const resultado = apurar(meses(ANO_CHEIO, variaveis));
    expect(resultado.pendencias).toEqual([12]);
    expect(resultado.valor).toBe(278_000);
  });
});

describe('accruedDecimo: projecao do aviso', () => {
  it('aviso de 30 dias soma 1 avo: 9 avos viram 10 (2.500,00)', () => {
    expect(apurar(meses(NOVE_AVOS), SALARIO, 1)).toEqual({
      valor: 250_000,
      avos: 10,
      pendencias: [],
    });
  });

  it('aviso de 60 dias soma 2 avos: 9 avos viram 11 (2.750,00)', () => {
    expect(apurar(meses(NOVE_AVOS), SALARIO, 2)).toEqual({
      valor: 275_000,
      avos: 11,
      pendencias: [],
    });
  });

  it('projecao de avos nunca passa de 12', () => {
    const dez = [30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 0, 0];
    expect(apurar(meses(dez)).avos).toBe(10);
    expect(apurar(meses(dez), SALARIO, 5)).toEqual({
      valor: SALARIO,
      avos: 12,
      pendencias: [],
    });
  });
});

describe('accruedDecimo: validacao', () => {
  it('rejeita salario negativo ou dias fora de 0 a 31', () => {
    expect(() => apurar(meses(ANO_CHEIO), -1)).toThrow(
      'dados do decimo invalidos',
    );
    expect(() => apurar(meses([32, ...ANO_CHEIO.slice(1)]))).toThrow(
      'dados do decimo invalidos',
    );
  });

  it('rejeita mes duplicado', () => {
    const lista = meses(ANO_CHEIO);
    lista[11] = { ...lista[11], mes: 1 };
    expect(lista).toHaveLength(12);
    expect(() => apurar(lista)).toThrow('dados do decimo invalidos');
  });

  it('rejeita mais de 12 entradas', () => {
    const treze = [
      ...meses(ANO_CHEIO),
      { mes: 13, diasDeVinculo: 30, variaveisCentavos: 0 },
    ];
    expect(() => apurar(treze)).toThrow('dados do decimo invalidos');
  });

  it('rejeita projecao fora de 0 a 12', () => {
    expect(() => apurar(meses(ANO_CHEIO), SALARIO, 13)).toThrow(
      'dados do decimo invalidos',
    );
  });
});

describe('parcelasDecimo', () => {
  it('1a parcela e 50% exato, sem descontos', () => {
    expect(parcelasDecimo(306_000, 0, tabelas).primeira).toBe(153_000);
  });

  it('1a parcela arredonda meio centavo para cima e a 2a recebe o resto', () => {
    const parcelas = parcelasDecimo(306_001, 0, tabelas);
    expect(parcelas.primeira).toBe(153_001);
    expect(parcelas.segunda).toBe(153_000);
  });

  it('2a parcela desconta INSS e IRRF sobre o 13o inteiro: 306.000 - 30.600 - 53.200', () => {
    const parcelas = parcelasDecimo(306_000, 0, tabelas);
    expect(parcelas.inss).toBe(30_600);
    expect(parcelas.irrf).toBe(53_200);
    expect(parcelas.segunda - parcelas.inss - parcelas.irrf).toBe(69_200);
  });

  it('IRRF com dependentes: deducao legal 40.000 + 40.000 passa do simplificado; base 320.000 gera 64.000', () => {
    const parcelas = parcelasDecimo(400_000, 2, tabelas);
    expect(parcelas.inss).toBe(40_000);
    expect(parcelas.irrf).toBe(64_000);
  });

  it('IRRF com redutor que zera o imposto de rendimentos ate 5.000,00', () => {
    expect(parcelasDecimo(400_000, 0, tabelasComRedutor).irrf).toBe(0);
  });

  it('INSS do 13o respeita o teto: 1.000.000 paga 10% de 800.000 = 80.000', () => {
    expect(parcelasDecimo(1_000_000, 0, tabelas).inss).toBe(80_000);
  });

  it('propriedade: 1a + 2a = total, INSS no teto e IRRF nao negativo em 300 cenarios', () => {
    const sortear = geradorInteiro(20261209);
    for (let i = 0; i < 300; i++) {
      const total = sortear(2_000_000);
      const parcelas = parcelasDecimo(total, sortear(5), tabelas);
      expect(parcelas.primeira + parcelas.segunda).toBe(total);
      expect(parcelas.inss).toBeLessThanOrEqual(80_000);
      expect(parcelas.irrf).toBeGreaterThanOrEqual(0);
    }
  });
});
