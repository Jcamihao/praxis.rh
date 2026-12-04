import { describe, expect, it } from 'vitest';
import { iniciais } from './iniciais';

describe('iniciais do avatar', () => {
  it('primeira letra do primeiro e do último nome', () => {
    expect(iniciais('Marina Santos')).toBe('MS');
  });

  it('um nome só vira uma letra', () => {
    expect(iniciais('Ana')).toBe('A');
  });

  it('ignora espaços extras e nomes do meio', () => {
    expect(iniciais('  joão  da silva ')).toBe('JS');
  });

  it('sem nome, sem letra', () => {
    expect(iniciais('')).toBe('');
    expect(iniciais('   ')).toBe('');
  });
});
