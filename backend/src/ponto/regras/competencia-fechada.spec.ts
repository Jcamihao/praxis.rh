import { competenciaFechadaDoDia } from './competencia-fechada';

describe('competenciaFechadaDoDia', () => {
  const novembro = [{ ano: 2026, mes: 11 }];

  it('ultimo dia de competencia fechada devolve o mes', () => {
    expect(competenciaFechadaDoDia(novembro, '2026-11-30')).toBe('2026-11');
  });

  it('primeiro dia de competencia fechada devolve o mes', () => {
    expect(competenciaFechadaDoDia(novembro, '2026-11-01')).toBe('2026-11');
  });

  it('primeiro dia do mes seguinte nao cai na competencia', () => {
    expect(competenciaFechadaDoDia(novembro, '2026-12-01')).toBeNull();
  });

  it('mesmo mes de outro ano nao conta', () => {
    expect(competenciaFechadaDoDia(novembro, '2025-11-30')).toBeNull();
  });

  it('sem competencias fechadas devolve null', () => {
    expect(competenciaFechadaDoDia([], '2026-11-30')).toBeNull();
  });

  it('mes de um digito sai com dois digitos', () => {
    expect(competenciaFechadaDoDia([{ ano: 2026, mes: 1 }], '2026-01-15')).toBe(
      '2026-01',
    );
  });

  it('cada dia cai em uma unica competencia fechada', () => {
    const fechadas = [
      { ano: 2026, mes: 10 },
      { ano: 2026, mes: 11 },
    ];
    expect(competenciaFechadaDoDia(fechadas, '2026-10-31')).toBe('2026-10');
    expect(competenciaFechadaDoDia(fechadas, '2026-11-01')).toBe('2026-11');
  });
});
