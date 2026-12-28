import { ContextoDias } from './calendario';
import { JORNADA_PADRAO } from './jornada';
import {
  MarcacaoDoDia,
  deltaDoDia,
  pendenciasDoVinculo,
  saldoDoVinculo,
} from './banco';

const vazio: ContextoDias = { diasNaoUteis: new Set(), ausencias: [] };
// Segunda 2026-12-07 a sexta 2026-12-11 sao dias uteis; sabado 2026-12-12 nao.
const cheio = (dia: string, saida: number | null = 1080): MarcacaoDoDia => ({
  dia,
  entrada: 540,
  saidaIntervalo: 720,
  retornoIntervalo: 780,
  saida,
});
const base = {
  admissao: '2026-12-01',
  desligamento: null,
  hoje: '2026-12-10',
  jornada: JORNADA_PADRAO,
  ctx: vazio,
};

describe('saldoDoVinculo', () => {
  it('dia util desconta a jornada; a jornada cumprida da zero', () => {
    // 8 h trabalhadas (480) - jornada 480 = 0.
    expect(
      saldoDoVinculo({
        ...base,
        marcacoes: [cheio('2026-12-07')],
        ajustesMin: 0,
      }),
    ).toBe(0);
  });

  it('hora extra em dia util soma; fim de semana trabalhado credita tudo', () => {
    // Quarta 12-09 com saida 19:00: 540 trabalhados (1140-540-60) - 480 = +60.
    const extra = cheio('2026-12-09', 1140);
    expect(saldoDoVinculo({ ...base, marcacoes: [extra], ajustesMin: 0 })).toBe(
      60,
    );
    // Domingo 12-06, sem intervalo, 60 min: nao util, entra inteiro.
    const fds = {
      dia: '2026-12-06',
      entrada: 540,
      saidaIntervalo: null,
      retornoIntervalo: null,
      saida: 600,
    };
    expect(
      saldoDoVinculo({ ...base, marcacoes: [extra, fds], ajustesMin: 0 }),
    ).toBe(120);
  });

  it('dia em aberto nao entra no saldo; ajuste entra com sinal', () => {
    expect(
      saldoDoVinculo({
        ...base,
        marcacoes: [cheio('2026-12-07', null)],
        ajustesMin: -30,
      }),
    ).toBe(-30);
  });

  it('marcacao antes da admissao ou depois do desligamento nao conta', () => {
    const antes = cheio('2026-11-30', 1140);
    const depois = { ...cheio('2026-12-08', 1140) };
    const r = saldoDoVinculo({
      ...base,
      desligamento: '2026-12-07',
      marcacoes: [antes, depois],
      ajustesMin: 0,
    });
    expect(r).toBe(0);
  });

  it('dia futuro (depois de hoje) nao conta no saldo', () => {
    const r = saldoDoVinculo({
      ...base,
      marcacoes: [cheio('2026-12-11', 1140)],
      ajustesMin: 0,
    });
    expect(r).toBe(0);
  });

  it('dia util desconta a jornada do vinculo, nao 480 fixo', () => {
    const r = saldoDoVinculo({
      ...base,
      jornada: { ...JORNADA_PADRAO, jornadaDiariaMin: 360 },
      marcacoes: [cheio('2026-12-07')],
      ajustesMin: 0,
    });
    // 480 trabalhados - 360 = +120.
    expect(r).toBe(120);
  });

  it('admissao no meio do mes: so conta a partir do dia de admissao', () => {
    const r = saldoDoVinculo({
      ...base,
      admissao: '2026-12-09',
      marcacoes: [cheio('2026-12-07', 1140), cheio('2026-12-09', 1140)],
      ajustesMin: 0,
    });
    // So o dia 09 conta: 540 trabalhados - 480 = +60.
    expect(r).toBe(60);
  });
});

describe('pendenciasDoVinculo', () => {
  const pend = (
    marcacoes: MarcacaoDoDia[],
    extra: Partial<Parameters<typeof pendenciasDoVinculo>[0]> = {},
  ) =>
    pendenciasDoVinculo({
      de: '2026-12-07',
      ate: '2026-12-11',
      admissao: '2026-12-01',
      desligamento: null,
      jornada: JORNADA_PADRAO,
      ctx: vazio,
      marcacoes: new Map(marcacoes.map((m) => [m.dia, m])),
      ...extra,
    });

  it('dia util sem marcacao vira pendencia; dia completo nao', () => {
    expect(pend([cheio('2026-12-07'), cheio('2026-12-08')])).toEqual([
      '2026-12-09',
      '2026-12-10',
      '2026-12-11',
    ]);
  });

  it('dia em aberto de dia passado tambem e pendencia', () => {
    expect(pend([cheio('2026-12-07', null)])).toContain('2026-12-07');
  });

  it('presumeSemRegistro: dia util sem marcacao some da lista; entrada sem saida continua', () => {
    // Sem o flag (default): tudo que nao foi marcado e pendencia.
    expect(pend([])).toEqual([
      '2026-12-07',
      '2026-12-08',
      '2026-12-09',
      '2026-12-10',
      '2026-12-11',
    ]);
    // Com o flag (registro por excecao vigente): nada sem registro e pendencia.
    expect(pend([], { presumeSemRegistro: true })).toEqual([]);
    // Entrada sem saida e anomalia real: continua pendencia com ou sem o flag.
    const aberta = cheio('2026-12-08', null);
    expect(pend([aberta])).toContain('2026-12-08');
    expect(pend([aberta], { presumeSemRegistro: true })).toEqual([
      '2026-12-08',
    ]);
    // Dia completo marcado nunca e pendencia, com ou sem o flag.
    expect(pend([cheio('2026-12-07')], { presumeSemRegistro: true })).toEqual(
      [],
    );
  });

  it('feriado, ausencia e fim de semana nao viram pendencia', () => {
    const ctx: ContextoDias = {
      diasNaoUteis: new Set(['2026-12-08']),
      ausencias: [{ tipo: 'FALTA', inicio: '2026-12-09', fim: '2026-12-09' }],
    };
    expect(pend([], { ctx, de: '2026-12-05', ate: '2026-12-11' })).toEqual([
      '2026-12-07',
      '2026-12-10',
      '2026-12-11',
    ]);
  });

  it('admissao no meio do mes: nada antes da admissao; desligamento corta a janela', () => {
    expect(
      pend([], { admissao: '2026-12-10', de: '2026-12-07', ate: '2026-12-11' }),
    ).toEqual(['2026-12-10', '2026-12-11']);
    expect(pend([], { desligamento: '2026-12-08' })).toEqual([
      '2026-12-07',
      '2026-12-08',
    ]);
  });
});

describe('deltaDoDia com ajuste de jornada', () => {
  it('reducao maior que a jornada nao deixa a jornada exigida negativa', () => {
    const curta = { ...JORNADA_PADRAO, jornadaDiariaMin: 90 };
    const delta = deltaDoDia('2026-12-07', 60, curta, vazio, {
      reducaoJornadaMin: 120,
      diaAbonado: false,
    });
    expect(delta).toBe(60);
  });
});

describe('saldoDoVinculo com ajusteDoDia (aviso trabalhado)', () => {
  const duasHoras = () => ({ reducaoJornadaMin: 120, diaAbonado: false });
  const abonado = () => ({ reducaoJornadaMin: 0, diaAbonado: true });
  // Segunda 12-07: entrada 540, saida 960, intervalo 60 = 360 min trabalhados.
  const seisHoras = (dia: string) => cheio(dia, 960);

  it('DUAS_HORAS: 6 h na jornada reduzida (360) zera o dia; sem ajuste da -120', () => {
    expect(
      saldoDoVinculo({
        ...base,
        marcacoes: [seisHoras('2026-12-07')],
        ajustesMin: 0,
        ajusteDoDia: duasHoras,
      }),
    ).toBe(0);
    expect(
      saldoDoVinculo({
        ...base,
        marcacoes: [seisHoras('2026-12-07')],
        ajustesMin: 0,
      }),
    ).toBe(-120);
  });

  it('SETE_DIAS abonado com batida credita o trabalhado (480) sem desconto', () => {
    expect(
      saldoDoVinculo({
        ...base,
        marcacoes: [cheio('2026-12-07')],
        ajustesMin: 0,
        ajusteDoDia: abonado,
      }),
    ).toBe(480);
  });

  it('dia abonado sem batida nao gera debito nem pendencia', () => {
    expect(
      saldoDoVinculo({
        ...base,
        marcacoes: [],
        ajustesMin: 0,
        ajusteDoDia: abonado,
      }),
    ).toBe(0);
    expect(
      pendenciasDoVinculo({
        de: '2026-12-07',
        ate: '2026-12-09',
        admissao: '2026-12-01',
        desligamento: null,
        jornada: JORNADA_PADRAO,
        ctx: vazio,
        marcacoes: new Map(),
        ajusteDoDia: (dia) => (dia <= '2026-12-08' ? abonado() : duasHoras()),
      }),
    ).toEqual(['2026-12-09']);
  });
});
