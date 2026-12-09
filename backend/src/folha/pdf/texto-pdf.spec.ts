import { paraWinAnsi, escaparTextoPdf, truncarTexto } from './texto-pdf';
import { larguraTexto, quebrarLinhas } from './metricas-helvetica';

describe('paraWinAnsi', () => {
  it('mantem acentos do portugues como bytes Latin-1', () => {
    const texto = 'Ação é ção ãõ çà âêô ü Ñ';
    expect(paraWinAnsi(texto)).toBe(texto);
  });

  it('troca caractere fora do repertorio por ? e controle por espaco', () => {
    expect(paraWinAnsi('preço € 😀\nfim')).toBe('preço ? ? fim');
  });
});

describe('escaparTextoPdf', () => {
  it('escapa parenteses e barra invertida', () => {
    expect(escaparTextoPdf('(a)\\b')).toBe('\\(a\\)\\\\b');
  });
});

describe('larguraTexto', () => {
  it('usa metrica Helvetica: 3 letras a b c em 10 pt = 16,12', () => {
    expect(larguraTexto('abc', 10)).toBeCloseTo(16.12, 5);
  });

  it('trata acento como a letra base', () => {
    expect(larguraTexto('á', 10)).toBe(larguraTexto('a', 10));
  });

  it('negrito e mais largo que regular (fator conservador)', () => {
    expect(larguraTexto('Total', 9, true)).toBeGreaterThan(
      larguraTexto('Total', 9),
    );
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
});

describe('truncarTexto', () => {
  it('mantem texto de ate 200 caracteres', () => {
    const texto = 'a'.repeat(200);
    expect(truncarTexto(texto)).toBe(texto);
  });

  it('corta acima de 200 caracteres com reticencias, em 200 no total', () => {
    const cortado = truncarTexto('b'.repeat(201));
    expect(cortado).toBe('b'.repeat(197) + '...');
    expect(cortado.length).toBe(200);
  });
});
