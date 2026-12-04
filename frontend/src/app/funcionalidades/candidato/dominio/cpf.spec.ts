import { describe, expect, it } from 'vitest';
import { cpfValido, mascararCpf, somenteDigitos } from './cpf';

describe('CPF do candidato', () => {
  it('aceita CPF válido com e sem máscara', () => {
    expect(cpfValido('529.982.247-25')).toBe(true);
    expect(cpfValido('52998224725')).toBe(true);
  });

  it('rejeita sequência repetida, dígito errado e tamanho errado', () => {
    expect(cpfValido('111.111.111-11')).toBe(false);
    expect(cpfValido('529.982.247-26')).toBe(false);
    expect(cpfValido('5299822472')).toBe(false);
    expect(cpfValido('')).toBe(false);
  });

  it('máscara aparece ao digitar', () => {
    expect(mascararCpf('5')).toBe('5');
    expect(mascararCpf('529')).toBe('529');
    expect(mascararCpf('5299')).toBe('529.9');
    expect(mascararCpf('52998224')).toBe('529.982.24');
    expect(mascararCpf('52998224725')).toBe('529.982.247-25');
    expect(mascararCpf('529.982.247-25')).toBe('529.982.247-25');
  });

  it('não passa de 11 dígitos ao mascarar', () => {
    expect(mascararCpf('529982247259')).toBe('529.982.247-25');
  });

  it('somenteDigitos remove máscara e espaços', () => {
    expect(somenteDigitos(' 529.982.247-25 ')).toBe('52998224725');
  });
});
