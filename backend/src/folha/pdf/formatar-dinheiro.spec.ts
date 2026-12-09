import { formatarReais } from './formatar-dinheiro';

describe('formatarReais', () => {
  it.each([
    [0, 'R$ 0,00'],
    [5, 'R$ 0,05'],
    [99, 'R$ 0,99'],
    [100, 'R$ 1,00'],
    [1000, 'R$ 10,00'],
    [123456789, 'R$ 1.234.567,89'],
    [100000000, 'R$ 1.000.000,00'],
    [-1, '-R$ 0,01'],
    [-123456, '-R$ 1.234,56'],
  ])('formata %i centavos como %s', (centavos, esperado) => {
    expect(formatarReais(centavos)).toBe(esperado);
  });

  it.each([
    Number.NaN,
    Number.POSITIVE_INFINITY,
    Number.NEGATIVE_INFINITY,
    1.5,
    2 ** 53,
  ])('recusa valor %s', (valor) => {
    expect(() => formatarReais(valor)).toThrow('valor monetario invalido');
  });
});
