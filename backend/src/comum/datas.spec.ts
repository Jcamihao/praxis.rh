import { hojeEmSaoPaulo } from './datas';

describe('hojeEmSaoPaulo', () => {
  it('no fuso de São Paulo, 02:30 UTC ainda é o dia anterior', () => {
    expect(hojeEmSaoPaulo(new Date('2026-12-02T02:30:00Z'))).toBe('2026-12-01');
  });

  it('no fuso de São Paulo, 03:30 UTC já é o dia novo', () => {
    expect(hojeEmSaoPaulo(new Date('2026-12-02T03:30:00Z'))).toBe('2026-12-02');
  });
});
