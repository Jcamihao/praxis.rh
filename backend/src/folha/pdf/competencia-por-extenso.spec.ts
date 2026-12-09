import { competenciaPorExtenso } from './competencia-por-extenso';

describe('competenciaPorExtenso', () => {
  it.each([
    ['2026-05', 'maio de 2026'],
    ['2026-01', 'janeiro de 2026'],
    ['2026-12', 'dezembro de 2026'],
  ])('%s vira %s', (competencia, esperado) => {
    expect(competenciaPorExtenso(competencia)).toBe(esperado);
  });
});
