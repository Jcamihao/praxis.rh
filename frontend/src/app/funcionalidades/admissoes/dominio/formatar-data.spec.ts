import { describe, expect, it } from 'vitest';
import { formatarData } from './formatar-data';

describe('formatarData (dd/mm/aaaa, horário de Brasília)', () => {
  it('data pura AAAA-MM-DD vira DD/MM/AAAA sem passar por Date', () => {
    expect(formatarData('2026-12-15')).toBe('15/12/2026');
    expect(formatarData('1990-05-01')).toBe('01/05/1990');
  });

  it('instante UTC mostra o dia de Brasília', () => {
    expect(formatarData('2026-12-02T12:00:00.000Z')).toBe('02/12/2026');
  });

  it('instante já no dia seguinte em UTC continua no dia anterior em Brasília', () => {
    expect(formatarData('2026-12-04T02:30:00.000Z')).toBe('03/12/2026');
  });

  it('valor que não é data volta como veio', () => {
    expect(formatarData('nao-e-data')).toBe('nao-e-data');
  });
});
