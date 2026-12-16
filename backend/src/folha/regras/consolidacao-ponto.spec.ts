import { diaDaSemana } from '../../ponto/regras/dias';
import { JORNADA_PADRAO } from '../../ponto/regras/jornada';
import type { Ausencia } from '../../ponto/regras/calendario';
import {
  consolidarPonto,
  saldoAnteriorDoPeriodo,
  consolidarSemPonto,
  contarFaltasNoPeriodo,
  excedenteDoTeto,
} from './consolidacao-ponto';
import {
  aplicarCorrecao,
  snapshotValido,
  snapshotZerado,
  type PeriodoCompetencia,
  type SnapshotConsolidacao,
} from './entrada';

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
          categoria: 'EMPRESA_15_DIAS',
        }),
      ]),
      ABRIL,
    );
    expect(s.pendencias).toEqual([]);
    expect(s.afastamentos).toEqual([
      { categoria: 'EMPRESA_15_DIAS', inicio: '2026-04-10', fim: '2026-05-04' },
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
          categoria: 'EMPRESA_15_DIAS',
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
      contarFaltasNoPeriodo(
        faltas,
        { de: '2026-04-01', ate: '2027-03-31' },
        () => true,
      ),
    ).toBe(4);
  });

  it('conta so ate o fim do periodo: falta que sai do mes nao entra (dias 29 e 30 apenas)', () => {
    const cruzaFim = [ausencia('FALTA', '2026-04-29', '2026-05-03')];
    expect(contarFaltasNoPeriodo(cruzaFim, ABRIL, () => true)).toBe(2);
  });

  it('so conta dia de trabalho da escala: falta em sabado nao entra', () => {
    const sabado = ausencia('FALTA', '2026-04-04', '2026-04-04');
    expect(
      contarFaltasNoPeriodo(
        [sabado],
        ABRIL,
        (dia) => diaDaSemana(dia) >= 1 && diaDaSemana(dia) <= 5,
      ),
    ).toBe(0);
  });

  it('falta em dia de ferias, afastamento ou atestado nao conta no aquisitivo', () => {
    const faltas = [
      ausencia('FALTA', '2026-04-06', '2026-04-06'),
      ausencia('FALTA', '2026-04-07', '2026-04-07'),
      ausencia('FALTA', '2026-04-08', '2026-04-08'),
      ausencia('FERIAS', '2026-04-06', '2026-04-06'),
      ausencia('LICENCA', '2026-04-07', '2026-04-07', {
        categoria: 'EMPRESA_15_DIAS',
      }),
      ausencia('ATESTADO', '2026-04-08', '2026-04-08'),
    ];
    expect(
      contarFaltasNoPeriodo(
        faltas,
        ABRIL,
        (dia) => diaDaSemana(dia) >= 1 && diaDaSemana(dia) <= 5,
      ),
    ).toBe(0);
  });

  it('conta so dentro da janela dada (recorte do periodo)', () => {
    const faltas = [ausencia('FALTA', '2026-03-02', '2026-03-06')];
    expect(
      contarFaltasNoPeriodo(
        faltas,
        ABRIL,
        (dia) => diaDaSemana(dia) >= 1 && diaDaSemana(dia) <= 5,
      ),
    ).toBe(0);
  });
});

describe('prorrogacao na consolidacao', () => {
  it('doenca que volta 30 dias depois do fim anterior: pendencia de afastamentos', () => {
    const s = consolidarSemPonto(
      VINCULO,
      ABRIL,
      [
        ausencia('LICENCA', '2026-04-05', '2026-04-30', {
          categoria: 'EMPRESA_15_DIAS',
        }),
      ],
      0,
      0,
      [
        {
          categoria: 'EMPRESA_15_DIAS',
          inicio: '2026-03-01',
          fim: '2026-03-20',
        },
      ],
    );
    expect(s.pendencias).toEqual(['afastamentos']);
  });

  it('sem anterior proximo: sem pendencia', () => {
    const s = consolidarSemPonto(
      VINCULO,
      ABRIL,
      [
        ausencia('LICENCA', '2026-04-05', '2026-04-30', {
          categoria: 'EMPRESA_15_DIAS',
        }),
      ],
      0,
      0,
      [
        {
          categoria: 'EMPRESA_15_DIAS',
          inicio: '2026-01-01',
          fim: '2026-01-10',
        },
      ],
    );
    expect(s.pendencias).toEqual([]);
  });
});

describe('dias com hora extra', () => {
  const batidas = (entrada: number, saida: number) => ({
    entrada,
    saidaIntervalo: null,
    retornoIntervalo: null,
    saida,
  });

  it('lista so os dias trabalhados alem da jornada, em ordem', () => {
    const marcacoes = new Map([
      ['2026-04-07', batidas(540, 1140)],
      ['2026-04-06', batidas(540, 1080)],
      ['2026-04-08', batidas(540, 1020)],
    ]);
    const s = consolidarPonto(
      {
        vinculo: VINCULO,
        jornada: JORNADA_PADRAO,
        ctx: { diasNaoUteis: new Set(), ausencias: [] },
        marcacoes: marcacoes as never,
        ajustesMin: 0,
      },
      ABRIL,
    );
    expect(s.diasComHe).toEqual(['2026-04-06', '2026-04-07']);
  });

  it('sem ponto nao ha dias com hora extra', () => {
    expect(consolidarSemPonto(VINCULO, ABRIL).diasComHe).toEqual([]);
  });
});

describe('teto mensal de HE', () => {
  it('excedeu o teto: so o que passa conta', () => {
    expect(excedenteDoTeto(600, 480)).toBe(120);
  });

  it('abaixo do teto: nada excedente', () => {
    expect(excedenteDoTeto(300, 480)).toBe(0);
  });

  it('exatamente no teto: nada excedente', () => {
    expect(excedenteDoTeto(480, 480)).toBe(0);
  });

  it('sem teto: nada excedente', () => {
    expect(excedenteDoTeto(900, null)).toBe(0);
  });

  it('teto zero e valido e conta tudo como excedente', () => {
    expect(excedenteDoTeto(0, 0)).toBe(0);
    expect(excedenteDoTeto(90, 0)).toBe(90);
  });
});

describe('snapshot com teto mensal', () => {
  const comoGravadoAntes = (): Record<string, unknown> => {
    const antigo: Record<string, unknown> = { ...snapshotZerado('v1') };
    delete antigo.minutosHeAcimaDoTeto;
    return antigo;
  };

  it('snapshot gravado sem o campo novo continua valido (ausente = 0)', () => {
    expect(snapshotValido(comoGravadoAntes(), 'v1', ABRIL)).toBe(true);
  });

  it('correcao em snapshot antigo, sem o campo novo, e aceita', () => {
    const corrigido = aplicarCorrecao(
      comoGravadoAntes() as SnapshotConsolidacao,
      { minutosHe50: 60 },
      ABRIL,
    );
    expect(corrigido).not.toBeNull();
    expect(corrigido?.minutosHe50).toBe(60);
  });

  it('campo do teto nao e editavel: correcao recusada (null)', () => {
    expect(
      aplicarCorrecao(
        snapshotZerado('v1'),
        { minutosHeAcimaDoTeto: 30 },
        ABRIL,
      ),
    ).toBeNull();
  });
});

describe('destino das horas na consolidacao', () => {
  const COM_HE_DE_150 = new Map([
    [
      '2026-04-06',
      {
        dia: '2026-04-06',
        entrada: 480,
        saida: 1110,
        saidaIntervalo: null,
        retornoIntervalo: null,
      },
    ],
  ]);
  const comHe = () => ({ ...visao([]), marcacoes: COM_HE_DE_150 });
  const parametros = (usaBancoDeHoras: boolean, teto: number | null) => ({
    limiteHeMensalMinutos: null,
    tetoHeMensalMinutos: teto,
    usaBancoDeHoras,
    noturnoDas: '22:00',
    noturnoAte: '05:00',
  });
  const consolidarComSaldoAnterior = (
    saldoAnteriorMin: number,
    params: ReturnType<typeof parametros>,
  ) => consolidarPonto(comHe(), ABRIL, params, 0, [], saldoAnteriorMin);

  it('sem usaBancoDeHoras: ignora o saldo anterior e o excedente e o do teto', () => {
    const s = consolidarComSaldoAnterior(-200, parametros(false, 60));
    expect(s.horasCompensadasMinutos).toBe(0);
    expect(s.horasExcedentesMinutos).toBe(90);
    expect(s.horasExcedentesMinutos).toBe(s.minutosHeAcimaDoTeto);
  });

  it('com banco: saldo anterior -250 e HE 150 compensam 150 (nao o saldo final -100)', () => {
    const s = consolidarComSaldoAnterior(-250, parametros(true, 60));
    expect(s.horasCompensadasMinutos).toBe(150);
    expect(s.horasExcedentesMinutos).toBe(0);
  });

  it('o saldo final continua em bancoHorasMinutos, sem uso na compensacao', () => {
    const s = consolidarPonto(
      { ...comHe(), ajustesMin: -250 },
      ABRIL,
      parametros(true, null),
      0,
      [],
      -250,
    );
    expect(s.bancoHorasMinutos).toBe(-100);
    expect(s.horasCompensadasMinutos).toBe(150);
  });

  it('saldo anterior zero (mes da admissao) ou credor nao compensa', () => {
    expect(
      consolidarComSaldoAnterior(0, parametros(true, 60))
        .horasCompensadasMinutos,
    ).toBe(0);
    expect(
      consolidarComSaldoAnterior(300, parametros(true, 60))
        .horasCompensadasMinutos,
    ).toBe(0);
  });

  it('total de HE e minutosHe50/100 exatos, com ou sem banco', () => {
    const com = consolidarComSaldoAnterior(-250, parametros(true, null));
    const sem = consolidarComSaldoAnterior(-250, parametros(false, null));
    expect(com.minutosHe50).toBe(150);
    expect(com.minutosHe100).toBe(0);
    expect(sem.minutosHe50).toBe(150);
    expect(sem.minutosHe100).toBe(0);
  });

  it('consolidar sem ponto: campos do destino zerados', () => {
    const s = consolidarSemPonto(VINCULO, ABRIL);
    expect(s.horasCompensadasMinutos).toBe(0);
    expect(s.horasExcedentesMinutos).toBe(0);
  });

  it('snapshot sem os campos novos (antigo) continua valido', () => {
    const antigo: Record<string, unknown> = { ...snapshotZerado('v1') };
    delete antigo.horasCompensadasMinutos;
    delete antigo.horasExcedentesMinutos;
    expect(snapshotValido(antigo, 'v1', ABRIL)).toBe(true);
  });

  it('campos do destino nao sao editaveis pela correcao', () => {
    expect(
      aplicarCorrecao(
        snapshotZerado('v1'),
        { horasCompensadasMinutos: 30 },
        ABRIL,
      ),
    ).toBeNull();
  });
});

describe('teto mensal na consolidacao de ponto', () => {
  const COM_HE_DE_150 = new Map([
    [
      '2026-04-06',
      {
        dia: '2026-04-06',
        entrada: 480,
        saida: 1110,
        saidaIntervalo: null,
        retornoIntervalo: null,
      },
    ],
  ]);
  const visaoComHe = () => ({ ...visao([]), marcacoes: COM_HE_DE_150 });
  const parametros = (teto: number | null) => ({
    limiteHeMensalMinutos: null,
    tetoHeMensalMinutos: teto,
    noturnoDas: '22:00',
    noturnoAte: '05:00',
  });

  it('150 min de HE com teto 60: 90 acima do teto, total de HE inalterado', () => {
    const s = consolidarPonto(visaoComHe(), ABRIL, parametros(60));
    expect(s.minutosHe50 + s.minutosHe100).toBe(150);
    expect(s.minutosHeAcimaDoTeto).toBe(90);
  });

  it('teto 0: tudo e excedente', () => {
    const s = consolidarPonto(visaoComHe(), ABRIL, parametros(0));
    expect(s.minutosHeAcimaDoTeto).toBe(150);
  });

  it('teto null: nenhum excedente', () => {
    const s = consolidarPonto(visaoComHe(), ABRIL, parametros(null));
    expect(s.minutosHeAcimaDoTeto).toBe(0);
  });
});

describe('correcao e destino das horas', () => {
  it('correcao que deixa HE abaixo de compensadas + excedentes e recusada', () => {
    const atual = {
      ...snapshotZerado('v1'),
      minutosHe50: 150,
      horasCompensadasMinutos: 100,
      horasExcedentesMinutos: 50,
    };
    expect(aplicarCorrecao(atual, { minutosHe50: 100 }, ABRIL)).toBeNull();
    expect(aplicarCorrecao(atual, { minutosHe50: 150 }, ABRIL)).not.toBeNull();
  });
});

describe('saldo anterior do banco com aviso previo trabalhado', () => {
  const DIA_CHEIO = new Map([
    [
      '2026-03-10',
      {
        dia: '2026-03-10',
        entrada: 540,
        saida: 1020,
        saidaIntervalo: null,
        retornoIntervalo: null,
      },
    ],
  ]);
  const comDiaCheio = () => ({ ...visao([]), marcacoes: DIA_CHEIO });
  const aviso = {
    tipo: 'TRABALHADO',
    inicio: '2026-03-01',
    fim: '2026-04-15',
    reducao: 'DUAS_HORAS_POR_DIA',
  };

  it('sem aviso, o dia cheio nao gera saldo', () => {
    expect(saldoAnteriorDoPeriodo(comDiaCheio(), ABRIL)).toBe(0);
  });

  it('com aviso de 2 h por dia comecado antes do mes, o dia cheio de marco vira +120 no saldo anterior', () => {
    expect(saldoAnteriorDoPeriodo(comDiaCheio(), ABRIL, aviso)).toBe(120);
  });

  it('aviso INDENIZADO nao altera o saldo anterior', () => {
    expect(
      saldoAnteriorDoPeriodo(comDiaCheio(), ABRIL, {
        ...aviso,
        tipo: 'INDENIZADO',
      }),
    ).toBe(0);
  });
});
