import { describe, expect, it } from 'vitest';
import { validarEmail } from './email';

describe('validarEmail', () => {
  it('pede o e-mail quando vazio ou só espaços', () => {
    expect(validarEmail('')).toBe('Informe um e-mail.');
    expect(validarEmail('   ')).toBe('Informe um e-mail.');
  });

  it.each(['semarroba', 'a@b', 'a@b.c', 'a b@c.com', '@c.com'])(
    'rejeita %s',
    (valor) => {
      expect(validarEmail(valor)).toBe('E-mail inválido. Confira o endereço.');
    },
  );

  it('aceita endereço válido, ignorando espaços nas pontas', () => {
    expect(validarEmail(' voce@empresa.com.br ')).toBe('');
  });
});
