import {
  inicioDaJanela,
  LIMITE_CONVITES_POR_HORA,
  passouDoLimite,
} from './limite-convite';

describe('passouDoLimite', () => {
  it('limite e 3 convites por hora', () => {
    expect(LIMITE_CONVITES_POR_HORA).toBe(3);
  });

  it('borda: 0, 1 e 2 passam; 3 e 4 bloqueiam', () => {
    expect([0, 1, 2].map(passouDoLimite)).toEqual([false, false, false]);
    expect([3, 4].map(passouDoLimite)).toEqual([true, true]);
  });
});

describe('inicioDaJanela', () => {
  it('recua 60 minutos', () => {
    const agora = new Date('2026-12-16T12:00:00.000Z');
    expect(inicioDaJanela(agora).toISOString()).toBe(
      '2026-12-16T11:00:00.000Z',
    );
  });
});
