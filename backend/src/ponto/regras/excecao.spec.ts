import {
  dentroDoLimiteDeExcecao,
  DIA_EXCECAO,
  LIMITE_EMPREGADOS_EXCECAO,
  diasDeExcecao,
  type ParametrosDiasExcecao,
} from './excecao';
import { JORNADA_PADRAO } from './jornada';
import type { Batidas } from './marcacao';

// 2024-03: 01 sex, 02 sab, 03 dom, 04 seg... JORNADA_PADRAO trabalha seg a sex (62).
const feira: Batidas = {
  entrada: 540,
  saidaIntervalo: 720,
  retornoIntervalo: 780,
  saida: 1080,
};

const base: ParametrosDiasExcecao = {
  de: '2024-03-01',
  ate: '2024-03-10',
  admissao: '2024-01-01',
  desligamento: null,
  jornada: JORNADA_PADRAO,
  diasNaoUteis: new Set<string>(['2024-03-18']),
  ocorrencias: [],
  marcacoes: new Map(),
  presume: true,
};

const com = (mais: Partial<ParametrosDiasExcecao>): ParametrosDiasExcecao => ({
  ...base,
  ...mais,
});

const tipoEm = (p: ParametrosDiasExcecao, dia: string): string | undefined =>
  diasDeExcecao(p).find((d) => d.dia === dia)?.tipo;

describe('limite do registro por excecao (CLT art. 74 par. 4o)', () => {
  it('20 emprega; 21 nao', () => {
    expect(LIMITE_EMPREGADOS_EXCECAO).toBe(20);
    expect(dentroDoLimiteDeExcecao(0)).toBe(true);
    expect(dentroDoLimiteDeExcecao(20)).toBe(true);
    expect(dentroDoLimiteDeExcecao(21)).toBe(false);
  });
});

describe('diasDeExcecao: classificacao por prioridade', () => {
  it('fora do vinculo nao aparece; dentro aparece', () => {
    const p = com({
      de: '2024-03-01',
      ate: '2024-03-05',
      admissao: '2024-03-04',
    });
    const dias = diasDeExcecao(p).map((d) => d.dia);
    expect(dias).toEqual(['2024-03-04', '2024-03-05']);
  });

  it('dia ja desligado nao aparece', () => {
    const p = com({
      de: '2024-03-04',
      ate: '2024-03-10',
      desligamento: '2024-03-06',
    });
    expect(diasDeExcecao(p).map((d) => d.dia)).toEqual([
      '2024-03-04',
      '2024-03-05',
      '2024-03-06',
    ]);
  });

  it('fim de semana e descanso; feriado e feriado mesmo em dia util', () => {
    expect(
      tipoEm(com({ de: '2024-03-04', ate: '2024-03-04' }), '2024-03-04'),
    ).toBe(DIA_EXCECAO.PRESUMIDO);
    expect(
      tipoEm(com({ de: '2024-03-02', ate: '2024-03-03' }), '2024-03-02'),
    ).toBe(DIA_EXCECAO.DESCANSO);
    expect(
      tipoEm(com({ de: '2024-03-02', ate: '2024-03-03' }), '2024-03-03'),
    ).toBe(DIA_EXCECAO.DESCANSO);
    // JORNADA_PADRAO usa seg a sex: 18/03/2024 e uma sexta feriado.
    expect(
      tipoEm(com({ de: '2024-03-18', ate: '2024-03-18' }), '2024-03-18'),
    ).toBe(DIA_EXCECAO.FERIADO);
    // Sabado feriado continua feriado (e o que o DP precisa saber).
    expect(
      tipoEm(
        com({
          de: '2024-03-02',
          ate: '2024-03-02',
          diasNaoUteis: new Set(['2024-03-02']),
        }),
        '2024-03-02',
      ),
    ).toBe(DIA_EXCECAO.FERIADO);
  });

  it('sem nada num dia util: presumido com regime vigente, sem registro sem ele', () => {
    expect(
      tipoEm(com({ de: '2024-03-04', ate: '2024-03-04' }), '2024-03-04'),
    ).toBe(DIA_EXCECAO.PRESUMIDO);
    expect(
      tipoEm(
        com({ de: '2024-03-04', ate: '2024-03-04', presume: false }),
        '2024-03-04',
      ),
    ).toBe(DIA_EXCECAO.SEM_REGISTRO);
  });

  it('afastamento (ate com fim em aberto) manda no dia util', () => {
    const p = com({
      de: '2024-03-04',
      ate: '2024-03-05',
      ocorrencias: [
        { id: 'af-1', tipo: 'AFASTAMENTO', inicio: '2024-03-04', fim: null },
      ],
    });
    const dias = diasDeExcecao(p);
    expect(dias[0]).toEqual({
      dia: '2024-03-04',
      tipo: DIA_EXCECAO.AFASTAMENTO,
      motivoId: 'af-1',
    });
    // O segundo dia (terca) segue coberto: fim em aberto nao encobre nada.
    expect(dias[1]).toEqual({
      dia: '2024-03-05',
      tipo: DIA_EXCECAO.AFASTAMENTO,
      motivoId: 'af-1',
    });
  });

  it('ocorrencia usa o proprio tipo (FERIAS, LICENCA, ATESTADO, FALTA, OUTRO)', () => {
    for (const tipo of ['FERIAS', 'LICENCA', 'ATESTADO', 'FALTA', 'OUTRO']) {
      const p = com({
        de: '2024-03-04',
        ate: '2024-03-04',
        ocorrencias: [
          { id: `oc-${tipo}`, tipo, inicio: '2024-03-04', fim: '2024-03-04' },
        ],
      });
      expect(tipoEm(p, '2024-03-04')).toBe(tipo);
    }
  });

  it('feriado vence ocorrencia; ocorrencia vence marcacao', () => {
    const feriadoComFalta = com({
      de: '2024-03-18',
      ate: '2024-03-18',
      ocorrencias: [{ tipo: 'FALTA', inicio: '2024-03-18', fim: '2024-03-18' }],
    });
    expect(tipoEm(feriadoComFalta, '2024-03-18')).toBe(DIA_EXCECAO.FERIADO);

    const marc = new Map<string, Batidas>([['2024-03-04', feira]]);
    const ausenciaComMarcacao = com({
      de: '2024-03-04',
      ate: '2024-03-04',
      ocorrencias: [
        {
          id: 'oc-a',
          tipo: 'ATESTADO',
          inicio: '2024-03-04',
          fim: '2024-03-04',
        },
      ],
      marcacoes: marc,
    });
    expect(tipoEm(ausenciaComMarcacao, '2024-03-04')).toBe('ATESTADO');
  });

  it('marcacao completa e marcada; sem saida e incompleta (regime ou nao)', () => {
    const completa = new Map<string, Batidas>([['2024-03-04', feira]]);
    const aberta = new Map<string, Batidas>([
      [
        '2024-03-04',
        {
          entrada: 540,
          saidaIntervalo: null,
          retornoIntervalo: null,
          saida: null,
        },
      ],
    ]);
    expect(
      tipoEm(
        com({ de: '2024-03-04', ate: '2024-03-04', marcacoes: completa }),
        '2024-03-04',
      ),
    ).toBe(DIA_EXCECAO.MARCADO);
    expect(
      tipoEm(
        com({ de: '2024-03-04', ate: '2024-03-04', marcacoes: aberta }),
        '2024-03-04',
      ),
    ).toBe(DIA_EXCECAO.MARCADO_INCOMPLETO);
    expect(
      tipoEm(
        com({
          de: '2024-03-04',
          ate: '2024-03-04',
          marcacoes: aberta,
          presume: false,
        }),
        '2024-03-04',
      ),
    ).toBe(DIA_EXCECAO.MARCADO_INCOMPLETO);
  });

  it('varre a janela toda em ordem', () => {
    const dias = diasDeExcecao(base);
    expect(dias.map((d) => d.dia)).toEqual([
      '2024-03-01',
      '2024-03-02',
      '2024-03-03',
      '2024-03-04',
      '2024-03-05',
      '2024-03-06',
      '2024-03-07',
      '2024-03-08',
      '2024-03-09',
      '2024-03-10',
    ]);
    expect(dias.map((d) => d.tipo)).toEqual([
      DIA_EXCECAO.PRESUMIDO, // 01 sex (dia util)
      DIA_EXCECAO.DESCANSO, // 02 sab
      DIA_EXCECAO.DESCANSO, // 03 dom
      DIA_EXCECAO.PRESUMIDO, // 04 seg
      DIA_EXCECAO.PRESUMIDO, // 05
      DIA_EXCECAO.PRESUMIDO, // 06
      DIA_EXCECAO.PRESUMIDO, // 07
      DIA_EXCECAO.PRESUMIDO, // 08 sex
      DIA_EXCECAO.DESCANSO, // 09 sab
      DIA_EXCECAO.DESCANSO, // 10 dom
    ]);
  });
});
