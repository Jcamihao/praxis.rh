import { describe, expect, it } from 'vitest';
import { formatarCpf, formatarTelefone } from './mascaras';

describe('máscaras de exibição (CPF e telefone)', () => {
  it('CPF de 11 dígitos vira 000.000.000-00', () => {
    expect(formatarCpf('52998224725')).toBe('529.982.247-25');
  });

  it('CPF já mascarado continua no mesmo formato', () => {
    expect(formatarCpf('529.982.247-25')).toBe('529.982.247-25');
  });

  it('CPF com tamanho errado volta como veio', () => {
    expect(formatarCpf('123')).toBe('123');
  });

  it('CPF ausente continua ausente', () => {
    expect(formatarCpf(null)).toBeNull();
  });

  it('celular de 11 dígitos vira (00) 00000-0000', () => {
    expect(formatarTelefone('11999990000')).toBe('(11) 99999-0000');
  });

  it('fixo de 10 dígitos vira (00) 0000-0000', () => {
    expect(formatarTelefone('1133334444')).toBe('(11) 3333-4444');
  });

  it('telefone com tamanho errado volta como veio', () => {
    expect(formatarTelefone('12345')).toBe('12345');
  });

  it('telefone ausente continua ausente', () => {
    expect(formatarTelefone(null)).toBeNull();
  });
});
