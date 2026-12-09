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
      '5fb6cf081a231ccd274106bf90608091f014f060919ea6e86fddca914f9e493a',
    );
  });

  it('so proventos', () => {
    expect(sha256(SO_PROVENTOS)).toBe(
      '22e6f4b915f07116ec01ba8840faad92790e58a3eadc36c8d50b6031d6691bbf',
    );
  });

  it('liquido negativo com 40 verbas em 2 paginas', () => {
    expect(conteudosDasPaginas(pdfHolerite(LIQUIDO_NEGATIVO_40))).toHaveLength(
      2,
    );
    expect(sha256(LIQUIDO_NEGATIVO_40)).toBe(
      '9b2c15bbfca05c11995161d13dee0f97a019a58126e58b1c23bc299cf958c654',
    );
  });
});
