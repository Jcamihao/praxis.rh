import { hojeEmSaoPaulo } from './datas';

// Relogio passado por parametro: nunca depende da hora real da maquina.
describe('hojeEmSaoPaulo', () => {
  it('02:00Z de 2026-12-09 ainda e 2026-12-08 em Sao Paulo (UTC-3)', () => {
    expect(hojeEmSaoPaulo(new Date('2026-12-09T02:00:00Z'))).toBe('2026-12-08');
  });

  it('03:00Z de 2026-12-09 ja e 2026-12-09 em Sao Paulo', () => {
    expect(hojeEmSaoPaulo(new Date('2026-12-09T03:00:00Z'))).toBe('2026-12-09');
  });
});
