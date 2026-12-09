import {
  holeriteBase,
  holeriteComVerbas,
  verbasAlternadas,
} from './holerite-fixtura-teste';
import { pdfHolerite } from './holerite-pdf';
import { conteudosDasPaginas } from './pdf-leitor-teste';
import { TAMANHO_PAGINA_A4 } from './pdf-escritor';

const SO_PROVENTOS = holeriteComVerbas([
  { codigo: '0001', descricao: 'Salario', evento: 'PROVENTO', valor: 250000 },
  {
    codigo: '0002',
    descricao: 'Horas extras 50%',
    evento: 'PROVENTO',
    valor: 10000,
  },
]);

const NEGATIVO_40 = holeriteComVerbas([
  ...Array.from({ length: 20 }, (_, i) => ({
    codigo: `P${i}`,
    descricao: `Provento ${i}`,
    evento: 'PROVENTO' as const,
    valor: 5000,
  })),
  ...Array.from({ length: 20 }, (_, i) => ({
    codigo: `D${i}`,
    descricao: `Deducao ${i}`,
    evento: 'DEDUCAO' as const,
    valor: 7500,
  })),
]);

function posicoesDeTexto(pdf: Buffer): { x: number; y: number }[] {
  return conteudosDasPaginas(pdf).flatMap((conteudo) =>
    Array.from(conteudo.matchAll(/(-?[\d.]+) (-?[\d.]+) Td/g), (m) => ({
      x: Number(m[1]),
      y: Number(m[2]),
    })),
  );
}

describe('nenhum texto fora da folha', () => {
  it.each([
    ['simples', holeriteBase()],
    ['so proventos', SO_PROVENTOS],
    ['liquido negativo com 40 verbas', NEGATIVO_40],
    ['300 verbas (limite)', holeriteComVerbas(verbasAlternadas(300))],
  ])('%s: x entre 0 e 595, y entre 0 e 842', (_nome, h) => {
    const posicoes = posicoesDeTexto(pdfHolerite(h));
    expect(posicoes.length).toBeGreaterThan(0);
    for (const { x, y } of posicoes) {
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThanOrEqual(TAMANHO_PAGINA_A4.largura);
      expect(y).toBeGreaterThanOrEqual(0);
      expect(y).toBeLessThanOrEqual(TAMANHO_PAGINA_A4.altura);
    }
  });
});
