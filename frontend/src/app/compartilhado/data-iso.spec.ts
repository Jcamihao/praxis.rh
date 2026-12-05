import { describe, expect, it } from 'vitest';
import { formatarDataIso, formatarPeriodoIso } from './data-iso';

describe('formatarDataIso', () => {
  it('troca AAAA-MM-DD por DD/MM/AAAA sem depender do fuso', () => {
    expect(formatarDataIso('2026-12-05')).toBe('05/12/2026');
  });

  it('devolve traço para vazio ou formato fora do padrão', () => {
    expect(formatarDataIso(null)).toBe('—');
    expect(formatarDataIso('05/12/2026')).toBe('—');
  });
});

describe('formatarPeriodoIso', () => {
  it('mostra dia e mês, sem ano, dentro do mesmo ano', () => {
    expect(formatarPeriodoIso('2027-01-05', '2027-01-16')).toBe(
      '05/01 – 16/01',
    );
  });

  it('um dia só aparece uma vez', () => {
    expect(formatarPeriodoIso('2026-12-12', '2026-12-12')).toBe('12/12');
  });

  it('mostra o ano dos dois lados quando o período cruza o ano', () => {
    expect(formatarPeriodoIso('2026-12-22', '2027-01-02')).toBe(
      '22/12/2026 – 02/01/2027',
    );
  });
});
