import { createHash } from 'node:crypto';
import { pdfHolerite } from './holerite-pdf';
import { HoleriteJson } from './holerite-tipos';
import { holeriteBase, holeriteComVerbas } from './holerite-fixtura-teste';
import { conteudosDasPaginas } from './pdf-leitor-teste';

const sha256 = (h: HoleriteJson): string =>
  createHash('sha256').update(pdfHolerite(h)).digest('hex');

const SO_PROVENTOS = holeriteComVerbas([
  { codigo: '0001', descricao: 'Salario', evento: 'PROVENTO', valor: 250000 },
  {
    codigo: '0002',
    descricao: 'Horas extras 50%',
    evento: 'PROVENTO',
    valor: 10000,
  },
]);

const LIQUIDO_NEGATIVO_40 = holeriteComVerbas([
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

describe('holerite PDF golden', () => {
  it('holerite simples', () => {
    expect(sha256(holeriteBase())).toBe(
      'ddc0c72fac2faff05d1be6f745510d3038fdaf539d7eac0802723c6a46b495cd',
    );
  });

  it('so proventos', () => {
    expect(sha256(SO_PROVENTOS)).toBe(
      'afc0c7feee7cea3b271baeb0895ad7a267974dc786911b545a14b93db484d129',
    );
  });

  it('liquido negativo com 40 verbas em 2 paginas', () => {
    expect(conteudosDasPaginas(pdfHolerite(LIQUIDO_NEGATIVO_40))).toHaveLength(
      2,
    );
    expect(sha256(LIQUIDO_NEGATIVO_40)).toBe(
      'c0b69186ddc4ec642990b4c184bfdf21593d82421a646776e20a3863f0044dcc',
    );
  });
});
