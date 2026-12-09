import { JORNADA_PADRAO } from '../../ponto/regras/jornada';
import type { Ausencia } from '../../ponto/regras/calendario';
import {
  consolidarPonto,
  consolidarSemPonto,
  contarFaltasNoPeriodo,
} from './consolidacao-ponto';
import type { PeriodoCompetencia } from './entrada';

const ABRIL: PeriodoCompetencia = { de: '2026-04-01', ate: '2026-04-30' };
const VINCULO = {
  id: 'v1',
  dataAdmissao: '2026-01-01',
  dataDesligamento: null,
};
const ausencia = (
  tipo: string,
  inicio: string,
  fim: string,
  extra: Partial<Ausencia> = {},
): Ausencia => ({
  tipo,
  inicio,
  fim,
  ...extra,
});
const visao = (ausencias: Ausencia[], diasNaoUteis: string[] = []) => ({
  vinculo: VINCULO,
  jornada: JORNADA_PADRAO,
  ctx: { diasNaoUteis: new Set(diasNaoUteis), ausencias },
  marcacoes: new Map(),
  ajustesMin: 0,
});

describe('ferias na consolidacao', () => {
  it('ferias que comecam no mes sem abono definido deixam pendencia', () => {
    const s = consolidarPonto(
      visao([ausencia('FERIAS', '2026-04-01', '2026-04-30')]),
      ABRIL,
    );
    expect(s.pendencias).toEqual(['ferias']);
  });

  it('ferias com abono definido viram fonte: abono, faltas do periodo aquisitivo e periodos', () => {
    const s = consolidarPonto(
      visao([ausencia('FERIAS', '2026-04-01', '2026-04-30', { abonoDias: 0 })]),
      ABRIL,
      undefined,
      2,
    );
    expect(s.pendencias).toEqual([]);
    expect(s.ferias).toEqual({
      abonoDias: 0,
      ausenciasPeriodoAquisitivo: 2,
      periodos: [{ inicio: '2026-04-01', fim: '2026-04-30' }],
    });
  });

  it('abono de ferias que comecou antes do mes nao e cobrado de novo neste mes', () => {
    const s = consolidarPonto(
      visao([ausencia('FERIAS', '2026-03-20', '2026-04-10', { abonoDias: 5 })]),
      ABRIL,
    );
    expect(s.ferias?.abonoDias).toBe(0);
  });

  it('falta em dia de ferias e descartada, nao conta como injustificada', () => {
    const s = consolidarPonto(
      visao([
        ausencia('FERIAS', '2026-04-01', '2026-04-10', { abonoDias: 0 }),
        ausencia('FALTA', '2026-04-06', '2026-04-06'),
      ]),
      ABRIL,
    );
    expect(s.faltasInjustificadas).toBe(0);
    expect(s.faltasDescartadas).toBe(1);
  });
});

describe('afastamento na consolidacao', () => {
  it('licenca com especie vira fonte da folha, sem pendencia', () => {
    const s = consolidarPonto(
      visao([
        ausencia('LICENCA', '2026-04-10', '2026-05-04', {
          especie: 'AUXILIO_DOENCA',
        }),
      ]),
      ABRIL,
    );
    expect(s.pendencias).toEqual([]);
    expect(s.afastamentos).toEqual([
      { especie: 'AUXILIO_DOENCA', inicio: '2026-04-10', fim: '2026-05-04' },
    ]);
  });

  it('licenca sem especie segue pendente', () => {
    const s = consolidarPonto(
      visao([ausencia('LICENCA', '2026-04-10', '2026-04-12')]),
      ABRIL,
    );
    expect(s.pendencias).toEqual(['afastamentos']);
  });

  it('atestado segue pendente (sem fonte definida)', () => {
    const s = consolidarPonto(
      visao([ausencia('ATESTADO', '2026-04-06', '2026-04-07')]),
      ABRIL,
    );
    expect(s.pendencias).toEqual(['afastamentos']);
  });

  it('falta em dia de afastamento some com contagem e vira descartada', () => {
    const s = consolidarPonto(
      visao([
        ausencia('LICENCA', '2026-04-10', '2026-04-30', {
          especie: 'AUXILIO_DOENCA',
        }),
        ausencia('FALTA', '2026-04-13', '2026-04-13'),
      ]),
      ABRIL,
    );
    expect(s.faltasInjustificadas).toBe(0);
    expect(s.faltasDescartadas).toBe(1);
  });

  it('falta fora de afastamento e ferias conta como injustificada', () => {
    const s = consolidarPonto(
      visao([ausencia('FALTA', '2026-04-13', '2026-04-13')]),
      ABRIL,
    );
    expect(s.faltasInjustificadas).toBe(1);
    expect(s.faltasDescartadas).toBe(0);
  });
});

describe('dias de repouso do mes (DSR)', () => {
  it('abril de 2026 tem 4 domingos e nenhum feriado cadastrado', () => {
    expect(consolidarPonto(visao([]), ABRIL).diasRepousoMes).toBe(4);
  });

  it('feriado cadastrado em dia util soma aos domingos', () => {
    expect(
      consolidarPonto(visao([], ['2026-04-03']), ABRIL).diasRepousoMes,
    ).toBe(5);
  });
});

describe('consolidacao sem modulo de ponto', () => {
  it('ferias com abono definido tambem vira fonte', () => {
    const s = consolidarSemPonto(
      VINCULO,
      ABRIL,
      [ausencia('FERIAS', '2026-04-01', '2026-04-30', { abonoDias: 0 })],
      0,
      0,
    );
    expect(s.pendencias).toEqual([]);
    expect(s.ferias?.periodos).toEqual([
      { inicio: '2026-04-01', fim: '2026-04-30' },
    ]);
  });

  it('licenca sem especie segue pendente', () => {
    const s = consolidarSemPonto(VINCULO, ABRIL, [
      ausencia('LICENCA', '2026-04-01', '2026-04-02'),
    ]);
    expect(s.pendencias).toEqual(['afastamentos']);
  });
});

describe('faltas do periodo aquisitivo', () => {
  it('conta so os dias de falta dentro do periodo', () => {
    const faltas = [
      ausencia('FALTA', '2026-03-30', '2026-04-02'),
      ausencia('FALTA', '2026-12-31', '2027-01-01'),
    ];
    expect(
      contarFaltasNoPeriodo(faltas, { de: '2026-04-01', ate: '2027-03-31' }),
    ).toBe(4);
  });
});
