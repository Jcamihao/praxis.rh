import {
  bloqueioParaAfastamento,
  bloqueioParaAusencia,
} from './bloqueios';

// O que o chamador filtra (afastamentos vivos, ferias que ocupam) entra nas listas; a regra
// so decide sobreposicao e quem manda.
const AFAST_ABERTO = { inicio: '2026-12-01', fim: null };
const AFAST_FECHADO = { inicio: '2026-11-01', fim: '2026-11-20' };
const FERIAS_GOZO = { inicio: '2026-12-10', fim: '2026-12-20' };

describe('bloqueioParaAusencia', () => {
  it('ferias sobre afastamento aberto bloqueiam', () => {
    expect(
      bloqueioParaAusencia(
        'FERIAS',
        { inicio: '2026-12-10', fim: '2027-01-10' },
        [AFAST_ABERTO],
        [],
      ),
    ).toEqual({
      bloqueio: 'vinculo tem afastamento em andamento',
      alerta: null,
    });
  });

  it('ferias sobre afastamento ja encerrado (que o chamador incluiu) tambem bloqueiam', () => {
    expect(
      bloqueioParaAusencia(
        'FERIAS',
        { inicio: '2026-11-15', fim: '2026-11-25' },
        [AFAST_FECHADO],
        [],
      ).bloqueio,
    ).toBe('vinculo tem afastamento em andamento');
  });

  it('ferias sobre afastamento aberto sempre esbarram: aberto vale ate o fim', () => {
    expect(
      bloqueioParaAusencia(
        'FERIAS',
        { inicio: '2027-02-01', fim: '2027-03-01' },
        [AFAST_ABERTO],
        [],
      ).bloqueio,
    ).toBe('vinculo tem afastamento em andamento');
  });

  it('ferias longe de afastamento encerrado passam', () => {
    expect(
      bloqueioParaAusencia(
        'FERIAS',
        { inicio: '2026-12-01', fim: '2026-12-30' },
        [AFAST_FECHADO],
        [],
      ),
    ).toEqual({ bloqueio: null, alerta: null });
  });

  it('atestado sobre afastamento aberto bloqueia com causa de cobertura', () => {
    expect(
      bloqueioParaAusencia(
        'ATESTADO',
        { inicio: '2026-12-05', fim: '2026-12-07' },
        [AFAST_ABERTO],
        [],
      ).bloqueio,
    ).toBe('periodo ja coberto por afastamento');
    expect(
      bloqueioParaAusencia(
        'LICENCA',
        { inicio: '2026-12-05', fim: '2026-12-07' },
        [AFAST_ABERTO],
        [],
      ).bloqueio,
    ).toBe('periodo ja coberto por afastamento');
  });

  it('atestado sobre afastamento encerrado nao bloqueia (a fonte de soma cuida)', () => {
    expect(
      bloqueioParaAusencia(
        'ATESTADO',
        { inicio: '2026-11-18', fim: '2026-11-25' },
        [AFAST_FECHADO],
        [],
      ),
    ).toEqual({ bloqueio: null, alerta: null });
  });

  it('atestado ou licenca sobre ferias em gozo viram alerta, nunca bloqueio', () => {
    for (const tipo of ['ATESTADO', 'LICENCA'] as const) {
      expect(
        bloqueioParaAusencia(
          tipo,
          { inicio: '2026-12-12', fim: '2026-12-14' },
          [],
          [FERIAS_GOZO],
        ),
      ).toEqual({
        bloqueio: null,
        alerta:
          'atestado durante ferias: regra matizada, conferir com contador',
      });
    }
  });

  it('ferias sobre ferias em gozo nao geram alerta de atestado', () => {
    expect(
      bloqueioParaAusencia(
        'FERIAS',
        { inicio: '2026-12-12', fim: '2026-12-15' },
        [],
        [FERIAS_GOZO],
      ),
    ).toEqual({ bloqueio: null, alerta: null });
  });

  it('encostado sem sobrepor nao e nada', () => {
    expect(
      bloqueioParaAusencia(
        'ATESTADO',
        { inicio: '2026-12-21', fim: '2026-12-22' },
        [],
        [FERIAS_GOZO],
      ),
    ).toEqual({ bloqueio: null, alerta: null });
  });
});

describe('bloqueioParaAfastamento', () => {
  it('overlap com ferias (qualquer ocupante) bloqueia', () => {
    expect(
      bloqueioParaAfastamento(
        { inicio: '2026-12-01', fim: null },
        [FERIAS_GOZO],
      ),
    ).toBe('vinculo tem ferias agendada ou em gozo');
    expect(
      bloqueioParaAfastamento(
        { inicio: '2026-12-01', fim: '2026-12-15' },
        [FERIAS_GOZO],
      ),
    ).toBe('vinculo tem ferias agendada ou em gozo');
  });

  it('afastamento todo antes das ferias passa', () => {
    expect(
      bloqueioParaAfastamento(
        { inicio: '2026-11-01', fim: '2026-11-30' },
        [FERIAS_GOZO],
      ),
    ).toBeNull();
  });
});
