import { competenciaPorExtenso } from './competencia-por-extenso';

describe('competenciaPorExtenso', () => {
  it.each([
    ['2026-01', 'janeiro de 2026'],
    ['2026-02', 'fevereiro de 2026'],
    ['2026-03', 'março de 2026'],
    ['2026-04', 'abril de 2026'],
    ['2026-05', 'maio de 2026'],
    ['2026-06', 'junho de 2026'],
    ['2026-07', 'julho de 2026'],
    ['2026-08', 'agosto de 2026'],
    ['2026-09', 'setembro de 2026'],
    ['2026-10', 'outubro de 2026'],
    ['2026-11', 'novembro de 2026'],
    ['2026-12', 'dezembro de 2026'],
  ])('%s vira %s', (competencia, esperado) => {
    expect(competenciaPorExtenso(competencia)).toBe(esperado);
  });
});
