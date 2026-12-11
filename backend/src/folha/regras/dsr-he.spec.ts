import { calcularDsrHorasExtras } from './dsr-he';

const he50 = (valor: number) => ({ codigo: 'HE50', evento: 'PROVENTO', valor });
const he100 = (valor: number) => ({
  codigo: 'HE100',
  evento: 'PROVENTO',
  valor,
});

describe('DSR sobre horas extras', () => {
  it('800 min de HE50 = 27273 de valor; abril tem 22 dias uteis e 4 domingos: DSR 4959', () => {
    // 27273 x 4 / 22 = 4958.7 -> 4959
    expect(calcularDsrHorasExtras([he50(27_273)], 22, 4)).toEqual([
      { codigo: 'DSR_HE', evento: 'PROVENTO', valor: 4_959 },
    ]);
  });

  it('soma HE50 e HE100 antes de dividir (uma unica arredondada)', () => {
    // (10000 + 5000) x 4 / 22 = 2727.27 -> 2727
    expect(calcularDsrHorasExtras([he50(10_000), he100(5_000)], 22, 4)).toEqual(
      [{ codigo: 'DSR_HE', evento: 'PROVENTO', valor: 2_727 }],
    );
  });

  it('sem hora extra ou sem dia de repouso nao ha DSR', () => {
    expect(calcularDsrHorasExtras([], 22, 4)).toEqual([]);
    expect(calcularDsrHorasExtras([he50(27_273)], 22, 0)).toEqual([]);
  });

  it('ignora verbas que nao sao hora extra', () => {
    const salario = {
      codigo: 'SALARIO_BASE',
      evento: 'PROVENTO',
      valor: 300_000,
    };
    expect(calcularDsrHorasExtras([salario], 22, 4)).toEqual([]);
  });

  it('dias uteis zerado e erro', () => {
    expect(() => calcularDsrHorasExtras([he50(1)], 0, 4)).toThrow(
      'dias uteis do mes invalidos',
    );
  });
});
