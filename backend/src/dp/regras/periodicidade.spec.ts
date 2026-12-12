import {
  periodicidadeAplicavel,
  type LinhaPeriodicidade,
  type OverridePeriodicidade,
} from './periodicidade';

// Regra de escolha da periodicidade do periodico NR-7 (design fase 2, task 2).
// Relogio (dataBase) sempre por parametro: proibido relogio interno.

const LINHAS: LinhaPeriodicidade[] = [
  { codigo: 'PERIODICO_PADRAO', mesesValidade: 24 },
  { codigo: 'PERIODICO_EXPOSTO', mesesValidade: 12 },
];

describe('periodicidadeAplicavel', () => {
  it('sem override vigente aplica PERIODICO_PADRAO', () => {
    expect(periodicidadeAplicavel(LINHAS, [], '2026-12-11')).toEqual({
      codigo: 'PERIODICO_PADRAO',
      mesesValidade: 24,
    });
  });

  it('override EXPOSTO vigente aplica 12 meses', () => {
    const overrides: OverridePeriodicidade[] = [
      { codigo: 'PERIODICO_EXPOSTO', vigenteDesde: '2026-01-01' },
    ];
    expect(periodicidadeAplicavel(LINHAS, overrides, '2026-12-11')).toEqual({
      codigo: 'PERIODICO_EXPOSTO',
      mesesValidade: 12,
    });
  });

  it('override com vigencia futura e ignorado', () => {
    const overrides: OverridePeriodicidade[] = [
      { codigo: 'PERIODICO_EXPOSTO', vigenteDesde: '2027-01-01' },
    ];
    expect(periodicidadeAplicavel(LINHAS, overrides, '2026-12-11')).toEqual({
      codigo: 'PERIODICO_PADRAO',
      mesesValidade: 24,
    });
  });

  it('com duas vigentes a mais recente vence', () => {
    const overrides: OverridePeriodicidade[] = [
      { codigo: 'PERIODICO_EXPOSTO', vigenteDesde: '2025-01-01' },
      { codigo: 'PERIODICO_PADRAO', vigenteDesde: '2026-06-01' },
    ];
    expect(periodicidadeAplicavel(LINHAS, overrides, '2026-12-11')).toEqual({
      codigo: 'PERIODICO_PADRAO',
      mesesValidade: 24,
    });
  });

  it('empate de vigencia decide por codigo ascendente (deterministico)', () => {
    const overrides: OverridePeriodicidade[] = [
      { codigo: 'PERIODICO_PADRAO', vigenteDesde: '2026-06-01' },
      { codigo: 'PERIODICO_EXPOSTO', vigenteDesde: '2026-06-01' },
    ];
    expect(periodicidadeAplicavel(LINHAS, overrides, '2026-12-11')).toEqual({
      codigo: 'PERIODICO_EXPOSTO',
      mesesValidade: 12,
    });
  });

  it('vigencia no proprio dia conta como vigente (limite inclusivo)', () => {
    const overrides: OverridePeriodicidade[] = [
      { codigo: 'PERIODICO_EXPOSTO', vigenteDesde: '2026-12-11' },
    ];
    expect(
      periodicidadeAplicavel(LINHAS, overrides, '2026-12-11')?.codigo,
    ).toBe('PERIODICO_EXPOSTO');
  });

  it('tabela sem a linha escolhida devolve null', () => {
    const soExposto: LinhaPeriodicidade[] = [
      { codigo: 'PERIODICO_EXPOSTO', mesesValidade: 12 },
    ];
    expect(periodicidadeAplicavel(soExposto, [], '2026-12-11')).toBeNull();
  });

  it('tabela vazia devolve null', () => {
    expect(periodicidadeAplicavel([], [], '2026-12-11')).toBeNull();
  });
});
