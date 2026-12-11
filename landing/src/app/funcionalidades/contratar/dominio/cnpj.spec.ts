import { describe, expect, it } from 'vitest';
import { cnpjValido, mascararCnpj } from './cnpj';

describe('cnpjValido', () => {
  it.each([
    '11.222.333/0001-81',
    '11222333000181',
    '45.723.174/0001-10',
    '12.345.678/0001-95',
  ])('aceita %s', (cnpj) => expect(cnpjValido(cnpj)).toBe(true));

  it.each(['11.222.333/0001-82', '11.222.333/0001-91', '12345678000196'])(
    'rejeita dígito verificador errado em %s',
    (cnpj) => expect(cnpjValido(cnpj)).toBe(false),
  );

  it('rejeita repetidos, tamanho errado e vazio', () => {
    expect(cnpjValido('11111111111111')).toBe(false);
    expect(cnpjValido('00000000000000')).toBe(false);
    expect(cnpjValido('1122233300018')).toBe(false);
    expect(cnpjValido('')).toBe(false);
  });
});

describe('mascararCnpj', () => {
  it.each([
    ['', ''],
    ['1', '1'],
    ['11', '11'],
    ['112', '11.2'],
    ['11222', '11.222'],
    ['112223', '11.222.3'],
    ['11222333', '11.222.333'],
    ['112223330', '11.222.333/0'],
    ['112223330001', '11.222.333/0001'],
    ['1122233300018', '11.222.333/0001-8'],
    ['11222333000181', '11.222.333/0001-81'],
    ['11.222.333/0001-81999', '11.222.333/0001-81'],
    ['ab11x', '11'],
  ])('mascara %s como %s', (entrada, esperado) => {
    expect(mascararCnpj(entrada)).toBe(esperado);
  });
});
