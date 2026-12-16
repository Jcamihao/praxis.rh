import {
  competenciaAnterior,
  folhaAtrasada,
  quintoDiaUtil,
} from './prazo-folha';

describe('competenciaAnterior', () => {
  it('devolve o mes anterior ao de hoje', () => {
    expect(competenciaAnterior('2026-12-08')).toEqual({ ano: 2026, mes: 11 });
  });

  it('janeiro aponta para dezembro do ano anterior', () => {
    expect(competenciaAnterior('2027-01-10')).toEqual({ ano: 2026, mes: 12 });
  });
});

describe('quintoDiaUtil', () => {
  it('dezembro/2026 sem feriados: 5º dia util e 07/12', () => {
    expect(quintoDiaUtil({ ano: 2026, mes: 12 }, [])).toBe('2026-12-07');
  });

  it('dezembro/2026 com 03/12 nao util: vai para 08/12', () => {
    expect(quintoDiaUtil({ ano: 2026, mes: 12 }, ['2026-12-03'])).toBe(
      '2026-12-08',
    );
  });

  it('mes que comeca em sabado (agosto/2026): pula fim de semana', () => {
    expect(quintoDiaUtil({ ano: 2026, mes: 8 }, [])).toBe('2026-08-07');
  });

  it('feriados nos dias 1 e 2 empurram o prazo para 09/12 (mes de 31 dias)', () => {
    expect(
      quintoDiaUtil({ ano: 2026, mes: 12 }, ['2026-12-01', '2026-12-02']),
    ).toBe('2026-12-09');
  });

  it('feriado no ultimo dia do mes nao muda o prazo', () => {
    expect(quintoDiaUtil({ ano: 2026, mes: 12 }, ['2026-12-31'])).toBe(
      '2026-12-07',
    );
  });

  it('janeiro/2027 sem feriado: 07/01', () => {
    expect(quintoDiaUtil({ ano: 2027, mes: 1 }, [])).toBe('2027-01-07');
  });

  it('janeiro/2027 com 1º de janeiro nao util: 08/01', () => {
    expect(quintoDiaUtil({ ano: 2027, mes: 1 }, ['2027-01-01'])).toBe(
      '2027-01-08',
    );
  });

  it('fevereiro bissexto (2028) comeca em terca: 07/02', () => {
    expect(quintoDiaUtil({ ano: 2028, mes: 2 }, [])).toBe('2028-02-07');
  });

  it('mes que comeca em segunda (fevereiro/2027): 5º dia util e 05/02', () => {
    expect(quintoDiaUtil({ ano: 2027, mes: 2 }, [])).toBe('2027-02-05');
  });
});

describe('folhaAtrasada', () => {
  const prazo = '2026-12-07';

  it('FECHADA nunca e atrasada, mesmo depois do prazo', () => {
    expect(folhaAtrasada('FECHADA', '2026-12-30', prazo)).toBe(false);
  });

  it('no dia do prazo ainda nao e atrasada', () => {
    expect(folhaAtrasada('SEM_COMPETENCIA', prazo, prazo)).toBe(false);
  });

  it('depois do prazo, sem competencia, e atrasada', () => {
    expect(folhaAtrasada('SEM_COMPETENCIA', '2026-12-08', prazo)).toBe(true);
  });

  it.each(['ABERTA', 'CONSOLIDADA', 'CALCULADA'] as const)(
    'depois do prazo, em %s, e atrasada',
    (estado) => {
      expect(folhaAtrasada(estado, '2026-12-08', prazo)).toBe(true);
    },
  );
});
