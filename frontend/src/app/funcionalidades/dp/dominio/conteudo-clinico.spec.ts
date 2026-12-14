import { describe, expect, it } from 'vitest';
import { contemConteudoClinico } from './conteudo-clinico';

describe('contemConteudoClinico', () => {
  it.each([
    'CID 10',
    'diagnóstico de lombar',
    'Doença crônica',
    'depressão',
    'hérnia de disco',
  ])('marca "%s"', (texto) => {
    expect(contemConteudoClinico(texto)).toBe(true);
  });

  it('deixa passar texto sem termo clínico', () => {
    expect(contemConteudoClinico('Sem restrição para a função.')).toBe(false);
    expect(contemConteudoClinico('')).toBe(false);
  });
});
