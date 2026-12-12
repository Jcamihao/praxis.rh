import { proximoDiaUtil } from './dia-util';

// Prazo da CAT (design fase 2, task 8): ate o 1º dia util seguinte ao da ocorrencia.
// Dia util estrito: seg-sex que nao e feriado; o dia da ocorrencia nunca e candidato.

describe('proximoDiaUtil', () => {
  it('sexta vai para a segunda', () => {
    expect(proximoDiaUtil('2026-12-11', [])).toBe('2026-12-14');
  });

  it('segunda vai para a terca e quarta para quinta', () => {
    expect(proximoDiaUtil('2026-12-07', [])).toBe('2026-12-08');
    expect(proximoDiaUtil('2026-12-09', [])).toBe('2026-12-10');
  });

  it('pula feriado na terca', () => {
    expect(proximoDiaUtil('2026-12-07', ['2026-12-08'])).toBe('2026-12-09');
  });

  it('sabado pula para a segunda (domingo nao vale)', () => {
    expect(proximoDiaUtil('2026-12-12', [])).toBe('2026-12-14');
  });

  it('emenda de feriado na sexta empurra para a segunda', () => {
    expect(proximoDiaUtil('2026-12-11', ['2026-12-14'])).toBe('2026-12-15');
  });

  it('virada de ano', () => {
    expect(proximoDiaUtil('2026-12-31', [])).toBe('2027-01-01');
    expect(proximoDiaUtil('2026-12-31', ['2027-01-01'])).toBe('2027-01-04');
  });
});
