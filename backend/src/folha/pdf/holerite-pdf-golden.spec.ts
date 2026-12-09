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
      '8da909a3c09b7fb76f3ed19301b61344685f90f485e3619f3618b9736d2c3bca',
    );
  });

  it('so proventos', () => {
    expect(sha256(SO_PROVENTOS)).toBe(
      '89df5cfc40006f3682c2efa7e1029f386f7d38f40ecf59e70448d98613293c3a',
    );
  });

  it('liquido negativo com 40 verbas em 2 paginas', () => {
    expect(conteudosDasPaginas(pdfHolerite(LIQUIDO_NEGATIVO_40))).toHaveLength(
      2,
    );
    expect(sha256(LIQUIDO_NEGATIVO_40)).toBe(
      'b45d432e8e511b6440dd187155fa942f1257d8a88715959b5f54800bf6b6eb5d',
    );
  });
});
