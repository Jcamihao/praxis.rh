import { diaCivil, hojeEmSaoPaulo, somarDias } from './datas';

describe('diaCivil', () => {
  it('devolve o dia UTC em AAAA-MM-DD, sem conversao de fuso', () => {
    expect(diaCivil(new Date('2026-12-15T00:00:00.000Z'))).toBe('2026-12-15');
  });

  it('23:59 UTC continua no mesmo dia', () => {
    expect(diaCivil(new Date('2026-12-15T23:59:59.999Z'))).toBe('2026-12-15');
  });
});

describe('hojeEmSaoPaulo', () => {
  it('no fuso de São Paulo, 02:30 UTC ainda é o dia anterior', () => {
    expect(hojeEmSaoPaulo(new Date('2026-12-02T02:30:00Z'))).toBe('2026-12-01');
  });

  it('no fuso de São Paulo, 03:30 UTC já é o dia novo', () => {
    expect(hojeEmSaoPaulo(new Date('2026-12-02T03:30:00Z'))).toBe('2026-12-02');
  });
});

describe('somarDias', () => {
  it('soma dias de calendario atravessando mes e ano', () => {
    expect(somarDias('2026-03-05', 15)).toBe('2026-03-20');
    expect(somarDias('2026-12-20', 15)).toBe('2027-01-04');
    expect(somarDias('2026-02-27', 3)).toBe('2026-03-02');
  });

  it('aceita passado e zero', () => {
    expect(somarDias('2026-03-20', -15)).toBe('2026-03-05');
    expect(somarDias('2026-03-05', 0)).toBe('2026-03-05');
  });
});
