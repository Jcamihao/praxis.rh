import { paraWinAnsi, escaparTextoPdf, truncarTexto } from './texto-pdf';

describe('paraWinAnsi', () => {
  it('mantem acentos do portugues como bytes Latin-1', () => {
    const texto = 'Ação é ção ãõ çà âêô ü Ñ';
    expect(paraWinAnsi(texto)).toBe(texto);
  });

  it('mapeia typografia Unicode para bytes WinAnsi', () => {
    expect(paraWinAnsi('€')).toBe('\x80');
    expect(paraWinAnsi('…')).toBe('\x85');
    expect(paraWinAnsi('‘’')).toBe('\x91\x92');
    expect(paraWinAnsi('“”')).toBe('\x93\x94');
    expect(paraWinAnsi('•')).toBe('\x95');
    expect(paraWinAnsi('–—')).toBe('\x96\x97');
  });

  it('troca fora do repertorio por ? (emoji, letra de outro alfabeto)', () => {
    expect(paraWinAnsi('😀ł')).toBe('??');
  });

  it('troca controles, tab, CR e NUL por espaco', () => {
    expect(paraWinAnsi('a\rb\tc\0d\ne')).toBe('a b c d e');
  });

  it('troca 0x7F e C1 (0x80-0x9F) sem mapeamento por ?', () => {
    expect(paraWinAnsi('\x7f')).toBe('?');
    expect(paraWinAnsi('\x81')).toBe('?');
    expect(paraWinAnsi('\x9f')).toBe('?');
  });

  it('mantem os bytes 0xA0-0xFF', () => {
    expect(paraWinAnsi('\xa0\xff')).toBe('\xa0\xff');
  });
});

describe('escaparTextoPdf', () => {
  it('escapa parenteses e barra invertida', () => {
    expect(escaparTextoPdf('(a)\\b')).toBe('\\(a\\)\\\\b');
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
