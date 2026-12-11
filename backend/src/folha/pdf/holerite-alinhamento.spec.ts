import { holeriteComVerbas } from './holerite-fixtura-teste';
import { pdfHolerite } from './holerite-pdf';
import { conteudosDasPaginas } from './pdf-leitor-teste';

const MARGEM_DIREITA = 555;
const TOLERANCIA = 0.5;

// Larguras do AFM somadas a mao: R 722, $ 556, espaco 278, digito 556, ponto 278, virgula 278.
const LARGURA_LIQUIDO_NEGRITO_11 = 59.928; // R$ 1.046,79 em Helvetica-Bold
const LARGURA_PROVENTOS_9 = 49.032; // R$ 1.234,56 em Helvetica
const LARGURA_DESCONTOS_9 = 41.526; // R$ 187,77 em Helvetica

function operacaoDoTexto(
  pdf: Buffer,
  texto: string,
): { x: number; tamanho: number; fonte: string } {
  const conteudo = conteudosDasPaginas(pdf)[0];
  const achados = Array.from(
    conteudo.matchAll(
      /BT \/(F[12]) ([\d.]+) Tf ([-\d.]+) ([-\d.]+) Td \((.*?)\) Tj ET/g,
    ),
  ).filter((m) => m[5] === texto);
  expect(achados).toHaveLength(1);
  const [, fonte, tamanho, x] = achados[0];
  return { x: Number(x), tamanho: Number(tamanho), fonte };
}

function holeriteComTotais() {
  return holeriteComVerbas([
    { codigo: '0001', descricao: 'Salario', evento: 'PROVENTO', valor: 100000 },
    { codigo: '0002', descricao: 'Extra', evento: 'PROVENTO', valor: 23456 },
    { codigo: '0100', descricao: 'INSS', evento: 'DEDUCAO', valor: 11000 },
    { codigo: '0101', descricao: 'IRRF', evento: 'DEDUCAO', valor: 7777 },
  ]);
}

describe('alinhamento a direita dos totais', () => {
  const pdf = pdfHolerite(holeriteComTotais());

  it('valor do Liquido em negrito termina na margem direita (555 +- 0,5)', () => {
    const { x, fonte, tamanho } = operacaoDoTexto(pdf, 'R$ 1.046,79');
    expect(fonte).toBe('F2');
    expect(tamanho).toBe(11);
    expect(
      Math.abs(x + LARGURA_LIQUIDO_NEGRITO_11 - MARGEM_DIREITA),
    ).toBeLessThanOrEqual(TOLERANCIA);
  });

  it('valor do Total de proventos termina na margem direita', () => {
    const { x } = operacaoDoTexto(pdf, 'R$ 1.234,56');
    expect(
      Math.abs(x + LARGURA_PROVENTOS_9 - MARGEM_DIREITA),
    ).toBeLessThanOrEqual(TOLERANCIA);
  });

  it('valor do Total de descontos termina na margem direita', () => {
    const { x } = operacaoDoTexto(pdf, 'R$ 187,77');
    expect(
      Math.abs(x + LARGURA_DESCONTOS_9 - MARGEM_DIREITA),
    ).toBeLessThanOrEqual(TOLERANCIA);
  });
});
