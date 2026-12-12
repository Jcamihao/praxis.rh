import { larguraTexto, quebrarLinhas } from './metricas-helvetica';

describe('larguraTexto (Helvetica e Helvetica-Bold do AFM)', () => {
  it('regular: l vale 222 e 0 vale 556', () => {
    expect(larguraTexto('l', 10)).toBeCloseTo(2.22, 6);
    expect(larguraTexto('0', 10)).toBeCloseTo(5.56, 6);
  });

  it('negrito: l vale 278 e 0 vale 556 (tabela propria, nao fator)', () => {
    expect(larguraTexto('l', 10, true)).toBeCloseTo(2.78, 6);
    expect(larguraTexto('0', 10, true)).toBeCloseTo(5.56, 6);
  });

  it('negrito de Total: 611+611+333+556+278 = 2389', () => {
    expect(larguraTexto('Total', 9, true)).toBeCloseTo(21.501, 6);
    expect(larguraTexto('Total', 9)).toBeCloseTo(20.007, 6);
  });

  it('euro, reticencias e aspas tipograficas usam a largura do AFM', () => {
    expect(larguraTexto('€', 10)).toBeCloseTo(5.56, 6);
    expect(larguraTexto('…', 10)).toBeCloseTo(10, 6);
    expect(larguraTexto('“', 10)).toBeCloseTo(3.33, 6);
  });

  it('acento usa a largura da letra base', () => {
    expect(larguraTexto('á', 10)).toBe(larguraTexto('a', 10));
    expect(larguraTexto('Ç', 10, true)).toBe(larguraTexto('C', 10, true));
  });

  it('quebra de linha usa a metrica do negrito quando pedida', () => {
    const palavra = 'llllllll';
    expect(quebrarLinhas(palavra, 20, 10)).toHaveLength(1);
    expect(quebrarLinhas(palavra, 20, 10, true)).toHaveLength(2);
  });
});

describe('quebrarLinhas', () => {
  it('quebra por palavras sem passar da largura', () => {
    const linhas = quebrarLinhas(
      'uma linha bem comprida para quebrar em varias',
      60,
      9,
    );
    expect(linhas.length).toBeGreaterThan(1);
    for (const linha of linhas)
      expect(larguraTexto(linha, 9)).toBeLessThanOrEqual(60);
    expect(linhas.join(' ')).toBe(
      'uma linha bem comprida para quebrar em varias',
    );
  });

  it('quebra palavra maior que a largura por caractere', () => {
    const linhas = quebrarLinhas('x'.repeat(40), 50, 9);
    expect(linhas.length).toBeGreaterThan(1);
    for (const linha of linhas)
      expect(larguraTexto(linha, 9)).toBeLessThanOrEqual(50);
    expect(linhas.join('')).toBe('x'.repeat(40));
  });

  it('texto vazio gera uma linha vazia', () => {
    expect(quebrarLinhas('', 50, 9)).toEqual(['']);
  });

  it('nao perde palavra quando a palavra inicial cabe sozinha', () => {
    expect(quebrarLinhas('ab cd', 1000, 9)).toEqual(['ab cd']);
  });
});
