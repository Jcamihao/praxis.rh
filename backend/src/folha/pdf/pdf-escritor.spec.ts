import { escreverPdf } from './pdf-escritor';
import { conteudosDasPaginas, lerXref } from './pdf-leitor-teste';

const PAGINAS = [
  'BT /F1 9 Tf 40 800 Td (Ola) Tj ET',
  'BT /F2 9 Tf 40 800 Td (Segunda) Tj ET',
];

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
    const texto = escreverPdf(PAGINAS).toString('latin1');
    const { offsets } = lerXref(escreverPdf(PAGINAS));
    expect(texto).toContain(`/Size ${offsets.length}`);
    expect(texto).toContain('/Root 1 0 R');
    expect(texto).not.toMatch(/\/Info|\/ID|CreationDate|ModDate/);
  });

  it('gera uma pagina por conteudo', () => {
    expect(conteudosDasPaginas(escreverPdf(PAGINAS))).toEqual(PAGINAS);
    expect(escreverPdf(PAGINAS).toString('latin1')).toContain('/Count 2');
  });

  it('Length informa o numero de bytes do conteudo', () => {
    const texto = escreverPdf(PAGINAS).toString('latin1');
    for (const conteudo of PAGINAS)
      expect(texto).toContain(`/Length ${conteudo.length} >>`);
  });

  it('mesma entrada gera os mesmos bytes', () => {
    expect(escreverPdf(PAGINAS).equals(escreverPdf(PAGINAS))).toBe(true);
  });
});
