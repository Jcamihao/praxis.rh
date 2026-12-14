import { describe, expect, it } from 'vitest';
import {
  jaTemAlteracaoNaData,
  ordenarAlteracoes,
  rotuloValidade,
} from './periodicidade';

describe('ordenarAlteracoes', () => {
  it('mais recente primeiro, empate pelo código, sem mexer na entrada', () => {
    const entrada = [
      { vigenteDesde: '2026-01-01', codigo: 'PERIODICO_PADRAO' as const },
      { vigenteDesde: '2026-06-01', codigo: 'PERIODICO_PADRAO' as const },
      { vigenteDesde: '2026-06-01', codigo: 'PERIODICO_EXPOSTO' as const },
    ];
    const saida = ordenarAlteracoes(entrada);
    expect(saida.map((a) => a.vigenteDesde + a.codigo)).toEqual([
      '2026-06-01PERIODICO_EXPOSTO',
      '2026-06-01PERIODICO_PADRAO',
      '2026-01-01PERIODICO_PADRAO',
    ]);
    expect(entrada[0]?.vigenteDesde).toBe('2026-01-01');
  });
});

describe('jaTemAlteracaoNaData', () => {
  it('compara só a data de início (o servidor guarda uma por empresa e data)', () => {
    const lista = [{ vigenteDesde: '2026-06-01' }];
    expect(jaTemAlteracaoNaData(lista, '2026-06-01')).toBe(true);
    expect(jaTemAlteracaoNaData(lista, '2026-06-02')).toBe(false);
  });
});

describe('rotuloValidade', () => {
  it('singular e plural', () => {
    expect(rotuloValidade(1)).toBe('1 mês');
    expect(rotuloValidade(12)).toBe('12 meses');
  });
});
