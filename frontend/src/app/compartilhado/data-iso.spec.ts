import { describe, expect, it } from 'vitest';
import { formatarDataIso } from './data-iso';

describe('formatarDataIso', () => {
  it('troca AAAA-MM-DD por DD/MM/AAAA sem depender do fuso', () => {
    expect(formatarDataIso('2026-12-05')).toBe('05/12/2026');
  });

  it('devolve traço para vazio ou formato fora do padrão', () => {
    expect(formatarDataIso(null)).toBe('—');
    expect(formatarDataIso('05/12/2026')).toBe('—');
  });
});
