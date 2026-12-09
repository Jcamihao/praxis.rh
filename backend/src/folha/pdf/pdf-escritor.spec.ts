import { escreverPdf } from './pdf-escritor';
import { conteudosDasPaginas, lerXref } from './pdf-leitor-teste';

const PAGINAS = [
  'BT /F1 9 Tf 40 800 Td (Ola) Tj ET',
  'BT /F2 9 Tf 40 800 Td (Segunda) Tj ET',
];

function paginasDeN(quantidade: number): string[] {
  return Array.from(
    { length: quantidade },
    (_, i) => `BT /F1 9 Tf 40 800 Td (Pagina ${i + 1}) Tj ET`,
  );
}

describe('escreverPdf', () => {
  it('comeca com cabecalho PDF 1.4 e termina com %%EOF', () => {
    const texto = escreverPdf(PAGINAS).toString('latin1');
    expect(texto.startsWith('%PDF-1.4\n')).toBe(true);
    expect(texto.endsWith('%%EOF\n')).toBe(true);
  });

  it('cada entrada do xref aponta para o objeto numerado correspondente', () => {
    const pdf = escreverPdf(PAGINAS);
    const { offsets } = lerXref(pdf);
    expect(offsets[0]).toBe(0);
    for (let numero = 1; numero < offsets.length; numero++) {
      const esperado = `${numero} 0 obj`;
      expect(
        pdf
          .subarray(offsets[numero], offsets[numero] + esperado.length)
          .toString('latin1'),
      ).toBe(esperado);
    }
  });

  it('startxref aponta para a palavra xref', () => {
    const pdf = escreverPdf(PAGINAS);
    const { startxref } = lerXref(pdf);
    expect(pdf.subarray(startxref, startxref + 4).toString('latin1')).toBe(
      'xref',
    );
  });

  it('trailer tem Size e Root e nao tem Info, ID nem data', () => {
    const pdf = escreverPdf(PAGINAS);
    const texto = pdf.toString('latin1');
    const { offsets } = lerXref(pdf);
    expect(texto).toContain(`/Size ${offsets.length}`);
    expect(texto).toContain('/Root 1 0 R');
    expect(texto).not.toMatch(/\/Info|\/ID|CreationDate|ModDate/);
  });

  it('gera uma pagina por conteudo', () => {
    expect(conteudosDasPaginas(escreverPdf(PAGINAS))).toEqual(PAGINAS);
  });

  it.each([1, 2, 3])('Kids e Count batem com %i pagina(s)', (quantidade) => {
    const texto = escreverPdf(paginasDeN(quantidade)).toString('latin1');
    const kids = /\/Kids \[([^\]]*)\] \/Count (\d+)/.exec(texto);
    expect(kids).not.toBeNull();
    expect(Number(kids?.[2])).toBe(quantidade);
    expect(kids?.[1].match(/\d+ 0 R/g)).toHaveLength(quantidade);
    for (const ref of kids?.[1].match(/\d+(?= 0 R)/g) ?? []) {
      expect(texto).toMatch(
        new RegExp(`(^|\\n)${ref} 0 obj\\n<< /Type /Page /`),
      );
    }
  });

  it('Length informa o numero de bytes do conteudo, inclusive com acento', () => {
    const conteudo = 'BT /F1 9 Tf 40 800 Td (Ação é ção) Tj ET';
    const texto = escreverPdf([conteudo]).toString('latin1');
    expect(texto).toContain(
      `/Length ${Buffer.byteLength(conteudo, 'latin1')} >>`,
    );
    expect(Buffer.byteLength(conteudo, 'latin1')).toBe(conteudo.length);
  });

  it('MediaBox e A4 literal (595 x 842)', () => {
    expect(escreverPdf(PAGINAS).toString('latin1')).toContain(
      '/MediaBox [0 0 595 842]',
    );
  });

  it('F1 aponta para Helvetica e F2 para Helvetica-Bold', () => {
    const texto = escreverPdf(PAGINAS).toString('latin1');
    expect(texto).toMatch(/\/F1 3 0 R \/F2 4 0 R/);
    expect(texto).toMatch(
      /3 0 obj\n<< \/Type \/Font \/Subtype \/Type1 \/BaseFont \/Helvetica \//,
    );
    expect(texto).toMatch(
      /4 0 obj\n<< \/Type \/Font \/Subtype \/Type1 \/BaseFont \/Helvetica-Bold \//,
    );
  });

  it('recusa conteudo com caractere acima de 0xFF', () => {
    expect(() => escreverPdf(['BT (€) Tj ET'])).toThrow(
      'conteudo fora de latin1',
    );
  });

  it('mesma entrada gera os mesmos bytes', () => {
    expect(escreverPdf(PAGINAS).equals(escreverPdf(PAGINAS))).toBe(true);
  });
});
