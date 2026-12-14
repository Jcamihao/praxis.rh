import { describe, expect, it } from 'vitest';
import { urgenciaDoPrazo } from './urgencia-prazo';

const HOJE = '2026-12-14';

describe('urgenciaDoPrazo', () => {
  it('vencido com a quantidade de dias', () => {
    expect(urgenciaDoPrazo('2026-12-13', HOJE)).toEqual({
      nivel: 'vencido',
      dias: -1,
      texto: 'Vencido há 1 dia',
    });
    expect(urgenciaDoPrazo('2026-12-10', HOJE).texto).toBe('Vencido há 4 dias');
  });

  it('perto quando faltam até 7 dias, inclusive hoje', () => {
    expect(urgenciaDoPrazo(HOJE, HOJE)).toEqual({
      nivel: 'perto',
      dias: 0,
      texto: 'Faltam 0 dias',
    });
    expect(urgenciaDoPrazo('2026-12-15', HOJE).texto).toBe('Faltam 1 dia');
    expect(urgenciaDoPrazo('2026-12-21', HOJE)).toEqual({
      nivel: 'perto',
      dias: 7,
      texto: 'Faltam 7 dias',
    });
  });

  it('ok quando faltam mais de 7 dias', () => {
    expect(urgenciaDoPrazo('2026-12-22', HOJE)).toEqual({
      nivel: 'ok',
      dias: 8,
      texto: 'Faltam 8 dias',
    });
  });
});
