import { mesEmSaoPaulo, semanaEmSaoPaulo } from './datas';

describe('mesEmSaoPaulo', () => {
  it('usa o mês local e inclui a virada do ano', () => {
    const faixa = mesEmSaoPaulo(new Date('2027-01-01T01:30:00Z'));
    expect(faixa.inicio.toISOString()).toBe('2026-12-01T03:00:00.000Z');
    expect(faixa.fim.toISOString()).toBe('2027-01-01T03:00:00.000Z');
  });
});

it('calcula a semana de segunda a domingo no fuso local', () => {
  const faixa = semanaEmSaoPaulo(new Date('2027-01-01T01:30:00Z'));
  expect(faixa.inicio.toISOString()).toBe('2026-12-28T03:00:00.000Z');
  expect(faixa.fim.toISOString()).toBe('2027-01-04T03:00:00.000Z');
});
