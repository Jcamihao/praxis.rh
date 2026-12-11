import { pdfHolerite } from './holerite-pdf';
import { HoleriteJson } from './holerite-tipos';
import {
  holeriteBase,
  holeriteComVerbas,
  verbasAlternadas,
} from './holerite-fixtura-teste';
import { conteudosDasPaginas, lerXref } from './pdf-leitor-teste';

const latin1 = (texto: string): Buffer => Buffer.from(texto, 'latin1');

function comVerbas(quantidade: number): HoleriteJson {
  return holeriteComVerbas(verbasAlternadas(quantidade));
}

describe('pdfHolerite', () => {
  it('comeca com PDF-1.4 e termina com %%EOF', () => {
    const texto = pdfHolerite(holeriteBase()).toString('latin1');
    expect(texto.startsWith('%PDF-1.4\n')).toBe(true);
    expect(texto.endsWith('%%EOF\n')).toBe(true);
  });

  it('tabela xref confere byte a byte com os objetos do arquivo', () => {
    const pdf = pdfHolerite(comVerbas(40));
    const { offsets, startxref } = lerXref(pdf);
    expect(pdf.subarray(startxref, startxref + 4).toString('latin1')).toBe(
      'xref',
    );
    for (let numero = 1; numero < offsets.length; numero++) {
      const esperado = `${numero} 0 obj`;
      expect(
        pdf
          .subarray(offsets[numero], offsets[numero] + esperado.length)
          .toString('latin1'),
      ).toBe(esperado);
    }
  });

  it('mesmos bytes em duas chamadas', () => {
    expect(pdfHolerite(comVerbas(40)).equals(pdfHolerite(comVerbas(40)))).toBe(
      true,
    );
  });

  it('escreve acentos em WinAnsi e escapa parenteses e barra invertida', () => {
    const h = holeriteComVerbas([
      {
        codigo: '0001',
        descricao: 'Gratificação (ção) \\ barra',
        evento: 'PROVENTO',
        valor: 100,
      },
    ]);
    const pdf = pdfHolerite(h);
    expect(pdf.includes(latin1('Gratificação'))).toBe(true);
    expect(pdf.includes(latin1('\\(ção\\)'))).toBe(true);
    expect(pdf.includes(latin1('\\\\ barra'))).toBe(true);
  });

  it('troca caractere fora do repertorio por ?', () => {
    const h = holeriteComVerbas([
      {
        codigo: '0001',
        descricao: 'Bônus 😀 extra',
        evento: 'PROVENTO',
        valor: 100,
      },
    ]);
    expect(pdfHolerite(h).includes(latin1('Bônus ? extra'))).toBe(true);
  });

  it('formata valores em reais com centavos', () => {
    const h = holeriteComVerbas([
      {
        codigo: '0001',
        descricao: 'Salario',
        evento: 'PROVENTO',
        valor: 123456,
      },
    ]);
    expect(pdfHolerite(h).includes(latin1('R$ 1.234,56'))).toBe(true);
  });

  it('mostra valor real de liquido negativo com aviso', () => {
    const h = holeriteComVerbas([
      { codigo: '0001', descricao: 'Salario', evento: 'PROVENTO', valor: 1000 },
      {
        codigo: '0100',
        descricao: 'Desconto',
        evento: 'DEDUCAO',
        valor: 150000,
      },
    ]);
    const pdf = pdfHolerite(h);
    expect(pdf.includes(latin1('-R$ 1.490,00'))).toBe(true);
    expect(pdf.includes(latin1('líquido negativo'))).toBe(true);
  });

  it('corta descricao longa com reticencias', () => {
    const h = holeriteComVerbas([
      {
        codigo: '0001',
        descricao: 'ABC '.repeat(70) + 'FIMUNICO',
        evento: 'PROVENTO',
        valor: 100,
      },
    ]);
    const pdf = pdfHolerite(h);
    expect(pdf.includes(latin1('FIMUNICO'))).toBe(false);
    expect(pdf.includes(latin1('...'))).toBe(true);
  });

  it('corta mensagem longa com reticencias', () => {
    const h = { ...holeriteBase(), mensagem: 'OI '.repeat(80) + 'FIMMSG' };
    const pdf = pdfHolerite(h);
    expect(pdf.includes(latin1('FIMMSG'))).toBe(false);
  });

  it('mostra CPF apenas mascarado e nao gera data ou hora', () => {
    const texto = pdfHolerite(holeriteBase()).toString('latin1');
    expect(texto).toContain('***.123.456-**');
    expect(texto).not.toMatch(
      /D:\d{8}|CreationDate|ModDate|\b\d{2}:\d{2}:\d{2}\b/,
    );
  });

  it('recusa CPF com 11 digitos com erro estavel', () => {
    const h = holeriteBase();
    h.empregado = { ...h.empregado, cpfMascarado: '12345678909' };
    expect(() => pdfHolerite(h)).toThrow('holerite invalido');
  });

  it('pagina unica traz rodape de pagina 1 de 1', () => {
    const paginas = conteudosDasPaginas(pdfHolerite(holeriteBase()));
    expect(paginas).toHaveLength(1);
    expect(paginas[0].includes('p\xE1gina 1 de 1')).toBe(true);
  });

  it.each([
    [0, 1],
    [1, 1],
    [30, 1],
    [32, 1],
    [33, 2],
    [40, 2],
    [60, 2],
  ])('%i verbas ocupam %i pagina(s)', (quantidade, paginas) => {
    expect(
      conteudosDasPaginas(pdfHolerite(comVerbas(quantidade))),
    ).toHaveLength(paginas);
  });

  it('repete cabecalho de colunas e rodape em cada pagina', () => {
    const paginas = conteudosDasPaginas(pdfHolerite(comVerbas(60)));
    expect(paginas.length).toBeGreaterThan(1);
    paginas.forEach((conteudo, indice) => {
      expect(conteudo.includes('C\xF3digo')).toBe(true);
      expect(
        conteudo.includes(`p\xE1gina ${indice + 1} de ${paginas.length}`),
      ).toBe(true);
    });
  });
});
