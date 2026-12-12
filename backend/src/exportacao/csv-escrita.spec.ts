import { escreverCsv } from './csv-escrita';

const BOM = String.fromCharCode(0xfeff);

describe('escreverCsv', () => {
  it('comeca com BOM e usa CRLF entre registros', () => {
    expect(escreverCsv(['a', 'b'], [['1', '2']])).toBe(BOM + 'a,b\r\n1,2\r\n');
  });

  it('so cabecalho quando nao ha linhas', () => {
    expect(escreverCsv(['a', 'b'], [])).toBe(BOM + 'a,b\r\n');
  });

  it('cita celula com virgula, aspas e quebra de linha (RFC 4180)', () => {
    const csv = escreverCsv(['x'], [['a,b'], ['say "oi"'], ['l1\nl2']]);
    expect(csv).toBe(BOM + 'x\r\n"a,b"\r\n"say ""oi"""\r\n"l1\nl2"\r\n');
  });

  it('neutraliza texto com formula antes de = + - @ tab', () => {
    const csv = escreverCsv(['x'], [['=1+1'], ['+x'], ['-x'], ['@x'], ['\tx']]);
    expect(csv).toBe(BOM + "x\r\n'=1+1\r\n'+x\r\n'-x\r\n'@x\r\n'\tx\r\n");
  });

  it('remove NUL e nao neutraliza texto comum', () => {
    const csv = escreverCsv(['x'], [['a' + String.fromCharCode(0) + 'b']]);
    expect(csv).toBe(BOM + 'x\r\nab\r\n');
  });

  it('celula numerica inteira sai crua, sem prefixo (valor negativo e zero)', () => {
    expect(escreverCsv(['v'], [[-123], [0], [42]])).toBe(
      BOM + 'v\r\n-123\r\n0\r\n42\r\n',
    );
  });

  it('texto que parece numero negativo continua neutralizado', () => {
    expect(escreverCsv(['v'], [['-123']])).toBe(BOM + "v\r\n'-123\r\n");
  });

  it('recusa numero que nao e inteiro seguro', () => {
    expect(() => escreverCsv(['v'], [[1.5]])).toThrow(
      'celula numerica invalida',
    );
  });
});
