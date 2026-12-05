import { describe, expect, it } from 'vitest';
import { hojeIsoSaoPaulo } from './data-sao-paulo';

describe('hojeIsoSaoPaulo', () => {
  it('usa o dia civil de São Paulo, não o UTC', () => {
    // 02:30 UTC de 5/12 ainda é 23:30 de 4/12 em São Paulo (UTC-3).
    expect(hojeIsoSaoPaulo(new Date('2026-12-05T02:30:00Z'))).toBe(
      '2026-12-04',
    );
    expect(hojeIsoSaoPaulo(new Date('2026-12-05T15:00:00Z'))).toBe(
      '2026-12-05',
    );
  });

  it('não muda com o fuso do aparelho (Tóquio, UTC)', () => {
    // 20:00 UTC de 4/12 já é 05:00 de 5/12 em Tóquio, mas 17:00 de 4/12 em São Paulo.
    expect(hojeIsoSaoPaulo(new Date('2026-12-04T20:00:00Z'))).toBe(
      '2026-12-04',
    );
  });
});
