import { larguraTexto } from './metricas-helvetica';
import { holeriteComVerbas, holeriteBase } from './holerite-fixtura-teste';
import { pdfHolerite } from './holerite-pdf';
import { conteudosDasPaginas } from './pdf-leitor-teste';

const LARGURA_MAXIMA = 515;

function textosDaPagina(
  pdf: Buffer,
): { texto: string; tamanho: number; negrito: boolean }[] {
  return Array.from(
    conteudosDasPaginas(pdf)[0].matchAll(
      /BT \/(F[12]) ([\d.]+) Tf ([-\d.]+) ([-\d.]+) Td \((.*?)\) Tj ET/g,
    ),
    (m) => ({ texto: m[5], tamanho: Number(m[2]), negrito: m[1] === 'F2' }),
  );
}

describe('cabecalho do holerite', () => {
  it('trunca com reticencias empresa e empregado que nao cabem na largura', () => {
    const h = holeriteComVerbas([
      { codigo: '0001', descricao: 'Salario', evento: 'PROVENTO', valor: 100 },
    ]);
    h.empresa = { ...h.empresa, nome: 'W'.repeat(120) };
    h.empregado = {
      ...h.empregado,
      nome: 'M'.repeat(120),
      cargo: 'C'.repeat(80),
      matricula: '1'.repeat(20),
    };
    const linhas = textosDaPagina(pdfHolerite(h));
    const cabidas = linhas.filter((l) => l.texto.endsWith('...'));
    expect(cabidas.length).toBeGreaterThanOrEqual(2);
    for (const linha of linhas.slice(0, 9)) {
      expect(
        larguraTexto(linha.texto, linha.tamanho, linha.negrito),
      ).toBeLessThanOrEqual(LARGURA_MAXIMA);
    }
  });

  it('nao trunca cabecalho que cabe', () => {
    const textos = textosDaPagina(pdfHolerite(holeriteBase())).map(
      (l) => l.texto,
    );
    expect(textos).toContain('Praxis Exemplo Ltda');
    expect(textos).toContain('Empregado: Maria da Conceicao');
    expect(
      textos.some((t) => t.startsWith('Empregado: ') && t.endsWith('...')),
    ).toBe(false);
  });

  it('codigo de 12 caracteres largos quebra em linhas sem sair da coluna', () => {
    const h = holeriteComVerbas([
      {
        codigo: 'WWWWWWWWWWWW',
        descricao: 'Salario',
        evento: 'PROVENTO',
        valor: 100,
      },
    ]);
    const textos = textosDaPagina(pdfHolerite(h));
    for (const linha of textos) {
      expect(
        larguraTexto(linha.texto, linha.tamanho, linha.negrito),
      ).toBeLessThanOrEqual(LARGURA_MAXIMA);
    }
    expect(textos.map((l) => l.texto).join('')).toContain(
      'WWWWWWWWWWWW'.slice(0, 6),
    );
  });
});
