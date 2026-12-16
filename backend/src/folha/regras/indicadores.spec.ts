import {
  absenteismoBps,
  heDoMesCentavos,
  inicioDaJanelaDeDozeMeses,
  lerIndicadoresDoSnapshot,
  rotatividade12mBps,
} from './indicadores';

describe('indicadores de folha (regras puras)', () => {
  it('HE do mes soma HE50, HE100 e DSR_HE e ignora as demais verbas', () => {
    expect(
      heDoMesCentavos([
        { codigo: 'HE50', valor: 1000 },
        { codigo: 'HE100', valor: 500 },
        { codigo: 'SALARIO_BASE', valor: 90000 },
      ]),
    ).toBe(1500);
    expect(heDoMesCentavos([{ codigo: 'DSR_HE', valor: 300 }])).toBe(300);
  });

  it('HE do mes sem verbas de hora extra e zero', () => {
    expect(heDoMesCentavos([])).toBe(0);
  });

  it('absenteismo: 22 faltas sobre 2.200 dias uteis somados = 1% (100 bps)', () => {
    expect(absenteismoBps(22, 2200)).toBe(100);
  });

  it('absenteismo com dias uteis somados diferentes: 4 faltas sobre 43 dias = 930 bps', () => {
    expect(absenteismoBps(4, 43)).toBe(930);
  });

  it('absenteismo sem dias uteis (zero) e null, nunca Infinity', () => {
    expect(absenteismoBps(1, 0)).toBeNull();
    expect(absenteismoBps(0, 0)).toBeNull();
  });

  it('rotatividade: 6 desligados sobre media de 45 ativos = 1333 bps', () => {
    expect(rotatividade12mBps(6, 40, 50)).toBe(1333);
  });

  it('rotatividade sem ativos (media 0) e null, nunca Infinity', () => {
    expect(rotatividade12mBps(1, 0, 0)).toBeNull();
  });

  it('snapshot valido devolve faltas e dias uteis', () => {
    expect(
      lerIndicadoresDoSnapshot({
        faltasInjustificadas: 2,
        diasUteisMes: 20,
        outro: 'x',
      }),
    ).toEqual({ faltasInjustificadas: 2, diasUteisMes: 20 });
  });

  it('snapshot sem campo, com string, negativo ou fracionado e ignorado', () => {
    expect(lerIndicadoresDoSnapshot({ diasUteisMes: 20 })).toBeNull();
    expect(
      lerIndicadoresDoSnapshot({ faltasInjustificadas: '2', diasUteisMes: 20 }),
    ).toBeNull();
    expect(
      lerIndicadoresDoSnapshot({ faltasInjustificadas: -1, diasUteisMes: 20 }),
    ).toBeNull();
    expect(
      lerIndicadoresDoSnapshot({ faltasInjustificadas: 1.5, diasUteisMes: 20 }),
    ).toBeNull();
    expect(lerIndicadoresDoSnapshot(null)).toBeNull();
  });

  it('janela de 12 meses: mesmo dia um ano antes', () => {
    expect(inicioDaJanelaDeDozeMeses('2026-12-16')).toBe('2025-12-16');
  });

  it('janela de 12 meses: 29 de fevereiro cai em 28 no ano sem bissexto', () => {
    expect(inicioDaJanelaDeDozeMeses('2028-02-29')).toBe('2027-02-28');
  });
});
