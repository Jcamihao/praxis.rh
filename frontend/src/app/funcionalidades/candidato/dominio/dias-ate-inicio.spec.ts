import { describe, expect, it } from 'vitest';
import { textoDiasAteInicio } from './dias-ate-inicio';

describe('textoDiasAteInicio', () => {
  it('dias à frente, amanhã e hoje', () => {
    expect(textoDiasAteInicio(14)).toBe('Início em 14 dias.');
    expect(textoDiasAteInicio(1)).toBe('Início amanhã.');
    expect(textoDiasAteInicio(0)).toBe('Início hoje.');
  });

  it('dias passados, ontem e há mais de um dia', () => {
    expect(textoDiasAteInicio(-1)).toBe('Início foi ontem.');
    expect(textoDiasAteInicio(-2)).toBe('Início foi há 2 dias.');
  });
});
