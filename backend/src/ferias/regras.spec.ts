import { BadRequestException, ConflictException } from '@nestjs/common';
import {
  diasCorridos,
  exigirCamposDaFolha,
  exigirDentroDoVinculo,
  exigirFracionamento,
  exigirSemSobreposicao,
  indicePeriodo,
  observacaoValida,
  periodoAquisitivo,
  periodoDasFerias,
  saldoFerias,
  situacaoInicial,
  somarMeses,
  validarAusencia,
} from './regras';

const AGORA = new Date('2026-06-01T15:00:00Z');
const ADMISSAO = '2025-03-10';
const VINCULO_ATIVO = { dataAdmissao: ADMISSAO, dataDesligamento: null };

describe('situacao inicial', () => {
  it('ferias e licenca nascem PREVISTA; as demais, REGISTRADA', () => {
    expect(situacaoInicial('FERIAS')).toBe('PREVISTA');
    expect(situacaoInicial('LICENCA')).toBe('PREVISTA');
    expect(situacaoInicial('ATESTADO')).toBe('REGISTRADA');
    expect(situacaoInicial('FALTA')).toBe('REGISTRADA');
    expect(situacaoInicial('OUTRO')).toBe('REGISTRADA');
  });
});

describe('dias e meses de calendario', () => {
  it('dias corridos contam as duas pontas', () => {
    expect(diasCorridos('2026-04-01', '2026-04-10')).toBe(10);
    expect(diasCorridos('2026-04-01', '2026-04-01')).toBe(1);
  });

  it('somar meses prende o dia ao ultimo dia do mes', () => {
    expect(somarMeses('2026-01-31', 1)).toBe('2026-02-28');
    expect(somarMeses('2024-01-31', 1)).toBe('2024-02-29');
    expect(somarMeses('2025-03-10', 12)).toBe('2026-03-10');
  });
});

describe('periodo aquisitivo', () => {
  it('periodo k vai de admissao+12k meses ate o dia anterior ao proximo', () => {
    expect(periodoAquisitivo(ADMISSAO, 0)).toEqual({
      inicio: '2025-03-10',
      fim: '2026-03-09',
    });
    expect(periodoAquisitivo(ADMISSAO, 1)).toEqual({
      inicio: '2026-03-10',
      fim: '2027-03-09',
    });
  });

  it('indice do periodo: -1 antes da admissao, depois o periodo que contem o dia', () => {
    expect(indicePeriodo(ADMISSAO, '2025-03-09')).toBe(-1);
    expect(indicePeriodo(ADMISSAO, '2026-03-09')).toBe(0);
    expect(indicePeriodo(ADMISSAO, '2026-03-10')).toBe(1);
    expect(indicePeriodo(ADMISSAO, '2027-03-10')).toBe(2);
  });

  it('ferias antes de completar 12 meses sao recusadas (400)', () => {
    expect(() => periodoDasFerias(ADMISSAO, '2026-03-09')).toThrow(
      BadRequestException,
    );
  });

  it('ferias que comecam no periodo p contam no periodo p-1', () => {
    expect(periodoDasFerias(ADMISSAO, '2026-03-10')).toBe(0);
    expect(periodoDasFerias(ADMISSAO, '2027-03-10')).toBe(1);
  });
});

describe('vinculo', () => {
  it('ausencia antes da admissao ou depois do desligamento: 400', () => {
    expect(() =>
      exigirDentroDoVinculo(
        'ATESTADO',
        '2025-03-09',
        '2025-03-10',
        VINCULO_ATIVO,
        AGORA,
      ),
    ).toThrow(BadRequestException);
    const desligado = {
      dataAdmissao: ADMISSAO,
      dataDesligamento: '2026-01-31',
    };
    expect(() =>
      exigirDentroDoVinculo(
        'FALTA',
        '2026-01-30',
        '2026-02-02',
        desligado,
        AGORA,
      ),
    ).toThrow(BadRequestException);
  });

  it('ausencia retroativa de vinculo desligado, dentro do vinculo, e aceita', () => {
    const desligado = {
      dataAdmissao: ADMISSAO,
      dataDesligamento: '2026-01-31',
    };
    expect(() =>
      exigirDentroDoVinculo(
        'ATESTADO',
        '2025-06-01',
        '2025-06-03',
        desligado,
        AGORA,
      ),
    ).not.toThrow();
  });

  it('ferias so para vinculo ativo: desligado hoje ou antes = 400; desligamento futuro = ativo', () => {
    const desligado = {
      dataAdmissao: ADMISSAO,
      dataDesligamento: '2026-01-31',
    };
    expect(() =>
      exigirDentroDoVinculo(
        'FERIAS',
        '2025-06-01',
        '2025-06-10',
        desligado,
        AGORA,
      ),
    ).toThrow('ferias so para vinculo ativo');
    const futuro = { dataAdmissao: ADMISSAO, dataDesligamento: '2026-12-31' };
    expect(() =>
      exigirDentroDoVinculo(
        'FERIAS',
        '2026-07-01',
        '2026-07-10',
        futuro,
        AGORA,
      ),
    ).not.toThrow();
  });
});

describe('fracionamento de ferias', () => {
  it('um periodo de ate 30 dias e aceito; mais de 30 no total, nao', () => {
    expect(() => exigirFracionamento([30])).not.toThrow();
    expect(() => exigirFracionamento([15, 16])).toThrow(BadRequestException);
  });

  it('no maximo 3 periodos', () => {
    expect(() => exigirFracionamento([14, 5, 5, 5])).toThrow(
      'ferias em mais de 3 periodos',
    );
  });

  it('cada periodo tem 5 dias ou mais', () => {
    expect(() => exigirFracionamento([14, 4])).toThrow(
      'cada periodo de ferias deve ter ao menos 5 dias',
    );
  });

  it('fracionadas exigem um periodo de 14 dias ou mais', () => {
    expect(() => exigirFracionamento([10, 5])).toThrow(
      'ferias fracionadas exigem um periodo de 14 dias ou mais',
    );
    expect(() => exigirFracionamento([14, 5, 5])).not.toThrow();
    expect(() => exigirFracionamento([14, 16])).not.toThrow();
  });
});

describe('sobreposicao', () => {
  it('periodos que se cruzam (inclusive um dia so) geram 409', () => {
    const outras = [{ inicio: '2026-04-10', fim: '2026-04-20' }];
    expect(() =>
      exigirSemSobreposicao('2026-04-20', '2026-04-25', outras),
    ).toThrow(ConflictException);
    expect(() =>
      exigirSemSobreposicao('2026-04-01', '2026-04-10', outras),
    ).toThrow(ConflictException);
  });

  it('periodos vizinhos (um comeca no dia seguinte ao fim) nao se cruzam', () => {
    const outras = [{ inicio: '2026-04-10', fim: '2026-04-20' }];
    expect(() =>
      exigirSemSobreposicao('2026-04-21', '2026-04-25', outras),
    ).not.toThrow();
  });
});

describe('validarAusencia', () => {
  it('fim anterior ao inicio: 400, antes de qualquer outra regra', () => {
    expect(() =>
      validarAusencia(
        { tipo: 'FALTA', inicio: '2026-04-10', fim: '2026-04-09' },
        VINCULO_ATIVO,
        AGORA,
        [],
      ),
    ).toThrow('fim anterior ao inicio');
  });

  it('ferias que sobrepoem uma ausencia de outro tipo: 409', () => {
    const outras = [
      {
        id: 'a',
        tipo: 'ATESTADO' as const,
        inicio: '2026-04-05',
        fim: '2026-04-07',
      },
    ];
    expect(() =>
      validarAusencia(
        { tipo: 'FERIAS', inicio: '2026-04-01', fim: '2026-04-06' },
        VINCULO_ATIVO,
        AGORA,
        outras,
      ),
    ).toThrow(ConflictException);
  });

  it('a propria ausencia (mesmo id) nao conta na sobreposicao', () => {
    const outras = [
      {
        id: 'a',
        tipo: 'FERIAS' as const,
        inicio: '2026-04-01',
        fim: '2026-04-10',
      },
    ];
    expect(() =>
      validarAusencia(
        { id: 'a', tipo: 'FERIAS', inicio: '2026-04-01', fim: '2026-04-14' },
        VINCULO_ATIVO,
        AGORA,
        outras,
      ),
    ).not.toThrow();
  });

  it('segunda fracao de ferias no mesmo periodo conta no fracionamento (total de 30)', () => {
    // Periodo 0 = 2025-03-10..2026-03-09. Ferias em 2026-04 contam no periodo 0.
    const outras = [
      {
        id: 'a',
        tipo: 'FERIAS' as const,
        inicio: '2026-04-01',
        fim: '2026-04-14',
      },
    ];
    expect(() =>
      validarAusencia(
        { tipo: 'FERIAS', inicio: '2026-06-01', fim: '2026-06-20' },
        VINCULO_ATIVO,
        AGORA,
        outras,
      ),
    ).toThrow('ferias excedem 30 dias do periodo aquisitivo');
    expect(() =>
      validarAusencia(
        { tipo: 'FERIAS', inicio: '2026-06-01', fim: '2026-06-05' },
        VINCULO_ATIVO,
        AGORA,
        outras,
      ),
    ).not.toThrow();
  });

  it('ferias de outro periodo nao entram no fracionamento do periodo 0', () => {
    const outras = [
      {
        id: 'a',
        tipo: 'FERIAS' as const,
        inicio: '2027-04-01',
        fim: '2027-04-14',
      },
    ];
    expect(() =>
      validarAusencia(
        { tipo: 'FERIAS', inicio: '2026-06-01', fim: '2026-06-20' },
        VINCULO_ATIVO,
        AGORA,
        outras,
      ),
    ).not.toThrow();
  });
});

describe('observacao', () => {
  it('vazia, so espacos ou ausente vira null', () => {
    expect(observacaoValida(undefined)).toBeNull();
    expect(observacaoValida(null)).toBeNull();
    expect(observacaoValida('   ')).toBeNull();
  });

  it('aparada; acima de 500 caracteres = 400; nao string = 400', () => {
    expect(observacaoValida('  ok  ')).toBe('ok');
    expect(() => observacaoValida('x'.repeat(501))).toThrow(
      BadRequestException,
    );
    expect(() => observacaoValida(42)).toThrow('observacao invalida');
  });
});

describe('saldo de ferias', () => {
  it('sem ferias e antes de completar 12 meses: lista vazia', () => {
    expect(saldoFerias(ADMISSAO, '2026-03-09', [])).toEqual([]);
  });

  it('periodo completo com uma ferias registrada e uma prevista (ambas no periodo 0)', () => {
    const saldo = saldoFerias(ADMISSAO, '2026-06-01', [
      { inicio: '2026-04-01', fim: '2026-04-10', situacao: 'REGISTRADA' },
      { inicio: '2026-12-01', fim: '2026-12-14', situacao: 'PREVISTA' },
    ]);
    expect(saldo).toEqual([
      {
        aquisitivoInicio: '2025-03-10',
        aquisitivoFim: '2026-03-09',
        direito: 30,
        usado: 10,
        previsto: 14,
        saldo: 6,
        fracoes: 2,
      },
    ]);
  });

  it('periodo com ferias marcadas alem do ultimo completo aparece na lista', () => {
    const saldo = saldoFerias(ADMISSAO, '2026-06-01', [
      { inicio: '2027-04-01', fim: '2027-04-05', situacao: 'PREVISTA' },
    ]);
    expect(saldo.map((p) => p.aquisitivoInicio)).toEqual([
      '2025-03-10',
      '2026-03-10',
    ]);
    expect(saldo[1]).toMatchObject({ previsto: 5, saldo: 25, fracoes: 1 });
  });
});

describe('campos da folha (abono e especie)', () => {
  it('abono so vale para ferias', () => {
    expect(() => exigirCamposDaFolha('LICENCA', { abonoDias: 3 })).toThrow(
      'abono so vale para ferias',
    );
    expect(() => exigirCamposDaFolha('FERIAS', { abonoDias: 3 })).not.toThrow();
  });

  it('especie so vale para licenca', () => {
    expect(() => exigirCamposDaFolha('FERIAS', { especie: 'OUTRA' })).toThrow(
      'especie so vale para licenca',
    );
    expect(() =>
      exigirCamposDaFolha('LICENCA', { especie: 'OUTRA' }),
    ).not.toThrow();
  });

  it('null limpa o campo em qualquer tipo', () => {
    expect(() =>
      exigirCamposDaFolha('FALTA', { abonoDias: null, especie: null }),
    ).not.toThrow();
  });
});
