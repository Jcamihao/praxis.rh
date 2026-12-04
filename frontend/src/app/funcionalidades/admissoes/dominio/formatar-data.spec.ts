import { describe, expect, it } from 'vitest';
import { formatarDataHoraSp, formatarDataIso } from './formatar-data';

describe('formatarDataHoraSp', () => {
  it('mostra o horário de Brasília mesmo com ISO em UTC', () => {
    // 2026-12-02T12:00Z é 09:00 em America/Sao_Paulo (UTC-3, sem horário de verão).
    expect(formatarDataHoraSp('2026-12-02T12:00:00.000Z')).toBe(
      '02/12/2026, 09:00',
    );
  });

  it('não muda o dia quando o UTC já é do dia seguinte', () => {
    expect(formatarDataHoraSp('2026-12-03T01:30:00.000Z')).toBe(
      '02/12/2026, 22:30',
    );
  });
});

describe('formatarDataIso', () => {
  it('troca AAAA-MM-DD por DD/MM/AAAA sem passar por Date', () => {
    expect(formatarDataIso('2026-12-15')).toBe('15/12/2026');
    expect(formatarDataIso('1990-05-01')).toBe('01/05/1990');
  });
});
