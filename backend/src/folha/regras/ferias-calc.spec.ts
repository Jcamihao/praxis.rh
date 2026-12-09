import {
  diasDeDireito,
  limiteAbono,
  verbasFerias,
  AVISO_FERIAS_PERDIDAS,
  AVISO_GOZO_ACIMA_DO_DIREITO,
  AVISO_GOZO_ACIMA_DO_TETO,
} from './ferias-calc';

const gozo = (
  salario: number,
  diasGozo: number,
  faltas: number,
  abonoDias = 0,
  limiteDias = 30,
) => verbasFerias({ salario, diasGozo, abonoDias, faltas, limiteDias });
const provento = (codigo: string, valor: number) => ({
  codigo,
  evento: 'PROVENTO',
  valor,
});

describe('faixas de direito por faltas (CLT art. 130)', () => {
  it.each([
    [0, 30],
    [5, 30],
    [6, 24],
    [14, 24],
    [15, 18],
    [23, 18],
    [24, 12],
    [32, 12],
    [33, null],
  ])('%i faltas dao %s dias de direito', (faltas, direito) => {
    expect(diasDeDireito(faltas)).toBe(direito);
  });
});

describe('ferias por dias de gozo', () => {
  it('30 dias de gozo: FERIAS = salario cheio e TERCO = 1/3', () => {
    // 300000 x 30 / 30 = 300000; 300000 x 30 / 90 = 100000
    expect(gozo(300_000, 30, 0).verbas).toEqual([
      provento('FERIAS', 300_000),
      provento('TERCO_FERIAS', 100_000),
    ]);
  });

  it('24 dias com faltas na faixa 6-14: FERIAS 240000, TERCO 80000', () => {
    // 300000 x 24 / 30 = 240000; 300000 x 24 / 90 = 80000
    expect(gozo(300_000, 24, 6).verbas).toEqual([
      provento('FERIAS', 240_000),
      provento('TERCO_FERIAS', 80_000),
    ]);
  });

  it('18 dias com faltas na faixa 15-23: FERIAS 180000, TERCO 60000', () => {
    // 300000 x 18 / 30 = 180000; 300000 x 18 / 90 = 60000
    expect(gozo(300_000, 18, 15).verbas).toEqual([
      provento('FERIAS', 180_000),
      provento('TERCO_FERIAS', 60_000),
    ]);
  });

  it('12 dias com faltas na faixa 24-32: FERIAS 120000, TERCO 40000', () => {
    // 300000 x 12 / 30 = 120000; 300000 x 12 / 90 = 40000
    expect(gozo(300_000, 12, 24).verbas).toEqual([
      provento('FERIAS', 120_000),
      provento('TERCO_FERIAS', 40_000),
    ]);
  });

  it('o terco arredonda uma vez, a partir da fracao exata', () => {
    // 100001 x 30 / 90 = 33333.67 -> 33334
    expect(gozo(100_001, 30, 0).verbas[1]).toEqual(
      provento('TERCO_FERIAS', 33_334),
    );
  });

  it('dias de gozo acima do direito por faltas sao limitados ao direito e avisados (sem erro)', () => {
    // direito 24 (6 faltas): 25 pedidos pagam 24
    expect(gozo(300_000, 25, 6)).toEqual({
      verbas: [provento('FERIAS', 240_000), provento('TERCO_FERIAS', 80_000)],
      avisos: [AVISO_GOZO_ACIMA_DO_DIREITO],
    });
  });

  it('gozo acima do teto de 30 dias pagos no mes e limitado ao teto e avisado', () => {
    // mes de 31 dias com 30 dias pagos por afastamento antes: sobra 1 dia de teto
    expect(gozo(300_000, 5, 0, 0, 1)).toEqual({
      verbas: [provento('FERIAS', 10_000), provento('TERCO_FERIAS', 3_333)],
      avisos: [AVISO_GOZO_ACIMA_DO_TETO],
    });
  });

  it('teto de dias de gozo fora da faixa e erro de programacao', () => {
    expect(() => gozo(300_000, 5, 0, 0, 31)).toThrow(
      'dias de ferias invalidos',
    );
  });

  it('sem dias de gozo e sem abono nao ha verba', () => {
    expect(gozo(300_000, 0, 0)).toEqual({ verbas: [], avisos: [] });
  });
});

describe('abono de ferias', () => {
  it('10 dias de abono com direito integral: ABONO = salario/30 x 10 + 1/3, arredondado uma vez', () => {
    // 300000 x 10 / 30 = 100000; terco 33333.33; total exato 300000 x 10 x 4 / 90 = 133333.33 -> 133333
    expect(gozo(300_000, 20, 0, 10).verbas).toEqual([
      provento('FERIAS', 200_000),
      provento('TERCO_FERIAS', 66_667),
      provento('ABONO_FERIAS', 133_333),
    ]);
  });

  it('abono acima de 10 dias e recusado', () => {
    expect(() => gozo(300_000, 19, 0, 11)).toThrow(
      'abono acima do limite de ferias',
    );
  });

  it('abono acima de 1/3 do direito e recusado: com 6-14 faltas (24 dias) o teto e 8', () => {
    expect(limiteAbono(24)).toBe(8);
    expect(() => gozo(300_000, 16, 6, 9)).toThrow(
      'abono acima do limite de ferias',
    );
    expect(gozo(300_000, 16, 6, 8).verbas.map((v) => v.codigo)).toContain(
      'ABONO_FERIAS',
    );
  });

  it('limite do abono por faixa: 30 -> 10, 24 -> 8, 18 -> 6, 12 -> 4', () => {
    expect([30, 24, 18, 12].map(limiteAbono)).toEqual([10, 8, 6, 4]);
  });
});

describe('perda do direito', () => {
  it('acima de 32 faltas nao ha verba de ferias e o aviso aparece', () => {
    expect(gozo(300_000, 5, 33)).toEqual({
      verbas: [],
      avisos: [AVISO_FERIAS_PERDIDAS],
    });
  });

  it('abono sem direito e recusado', () => {
    expect(() => gozo(300_000, 0, 33, 2)).toThrow('abono sem direito a ferias');
  });
});
