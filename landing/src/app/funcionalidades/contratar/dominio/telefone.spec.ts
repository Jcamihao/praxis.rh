import { describe, expect, it } from 'vitest';
import { mascararTelefone } from './telefone';

describe('mascararTelefone', () => {
  it.each([
    ['', ''],
    ['1', '(1'],
    ['11', '(11'],
    ['119', '(11) 9'],
    ['119876', '(11) 9876'],
    ['1198765', '(11) 9876-5'],
    ['1132345678', '(11) 3234-5678'],
    ['11987654321', '(11) 98765-4321'],
    ['119876543219999', '(11) 98765-4321'],
    ['(11) 98765-4321', '(11) 98765-4321'],
  ])('mascara %s como %s', (entrada, esperado) => {
    expect(mascararTelefone(entrada)).toBe(esperado);
  });
});
