import { holeriteComVerbas } from './holerite-fixtura-teste';
import { pdfHolerite } from './holerite-pdf';
import { lerXref } from './pdf-leitor-teste';

const DESCRICAO_MALICIOSA = 'x) Tj ET endstream endobj 1 0 obj << >> %%EOF (y';

function holerite(descricao: string) {
  return holeriteComVerbas([
    { codigo: '0001', descricao, evento: 'PROVENTO', valor: 100000 },
    { codigo: '0002', descricao: 'Plano', evento: 'DEDUCAO', valor: 1000 },
  ]);
}

function estrutura(pdf: Buffer) {
  const texto = pdf.toString('latin1');
  return {
    cabecalhosDeObjeto: texto.match(/^\d+ 0 obj$/gm)?.length ?? 0,
    endobj: texto.match(/^endobj$/gm)?.length ?? 0,
    xref: lerXref(pdf),
  };
}

describe('texto malicioso nao quebra a estrutura do PDF', () => {
  const limpo = estrutura(pdfHolerite(holerite('Salario')));
  const malicioso = pdfHolerite(holerite(DESCRICAO_MALICIOSA));
  const dados = estrutura(malicioso);

  it('mesmo numero de objetos e de endobj que o caso sem injecao', () => {
    expect(dados.cabecalhosDeObjeto).toBe(limpo.cabecalhosDeObjeto);
    expect(dados.endobj).toBe(limpo.endobj);
  });

  it('xref continua apontando para cada objeto N 0 obj', () => {
    expect(dados.xref.offsets).toHaveLength(limpo.xref.offsets.length);
    for (let numero = 1; numero < dados.xref.offsets.length; numero++) {
      const esperado = `${numero} 0 obj`;
      const inicio = dados.xref.offsets[numero];
      expect(
        malicioso.subarray(inicio, inicio + esperado.length).toString('latin1'),
      ).toBe(esperado);
    }
  });

  it('parenteses e o texto injetado ficam escapados dentro da string', () => {
    const texto = malicioso.toString('latin1');
    expect(texto).toContain(
      'x\\) Tj ET endstream endobj 1 0 obj << >> %%EOF \\(y',
    );
  });
});
