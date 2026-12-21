import { BadRequestException } from '@nestjs/common';
import {
  ANTECEDENCIA_AVISO_DIAS,
  BLOQUEIA_APLICAR_SEM_AVISOS,
  classificarVinculo,
  conflitoDeSobreposicao,
  MAXIMO_PERIODOS_POR_ANO,
  MINIMO_DIAS_PERIODO,
  MESES_PARA_DIREITO,
  pendenciasDeAviso,
  prazoDoAviso,
  validarPeriodoColetivo,
} from './regras-coletivas';

const SEM_AVISOS = {
  avisoMinisterioEm: null,
  avisoSindicatoEm: null,
  avisoLocalEm: null,
};

function erroDe(execucao: () => void): BadRequestException {
  try {
    execucao();
  } catch (erro) {
    return erro as BadRequestException;
  }
  throw new Error('esperava BadRequestException');
}

describe('constantes', () => {
  it('usam os valores acordados', () => {
    expect(MINIMO_DIAS_PERIODO).toBe(10);
    expect(MAXIMO_PERIODOS_POR_ANO).toBe(2);
    expect(ANTECEDENCIA_AVISO_DIAS).toBe(15);
    expect(MESES_PARA_DIREITO).toBe(12);
    expect(BLOQUEIA_APLICAR_SEM_AVISOS).toBe(false);
  });
});

describe('validarPeriodoColetivo', () => {
  it('aceita periodo com exatamente 10 dias', () => {
    expect(() =>
      validarPeriodoColetivo({ inicio: '2026-03-01', fim: '2026-03-10' }, []),
    ).not.toThrow();
  });

  it('recusa periodo com 9 dias', () => {
    expect(() =>
      validarPeriodoColetivo({ inicio: '2026-03-01', fim: '2026-03-09' }, []),
    ).toThrow(BadRequestException);
  });

  it('recusa fim anterior ao inicio', () => {
    expect(() =>
      validarPeriodoColetivo({ inicio: '2026-03-20', fim: '2026-03-01' }, []),
    ).toThrow('fim anterior ao inicio do periodo coletivo');
  });

  it('recusa datas invalidas e fora do formato AAAA-MM-DD', () => {
    const invalidas = ['2026-02-30', '2026-1-05', '', 'abc', '2026-13-01'];
    for (const dia of invalidas) {
      expect(() =>
        validarPeriodoColetivo({ inicio: dia, fim: '2026-03-20' }, []),
      ).toThrow('data do periodo invalida');
    }
  });

  it('aceita 29/02 em ano bissexto e recusa 29/02 em ano comum', () => {
    expect(() =>
      validarPeriodoColetivo({ inicio: '2028-02-20', fim: '2028-02-29' }, []),
    ).not.toThrow();
    expect(() =>
      validarPeriodoColetivo({ inicio: '2027-02-20', fim: '2027-02-29' }, []),
    ).toThrow('data do periodo invalida');
  });

  it('recusa o terceiro periodo no mesmo ano civil', () => {
    const existentes = [
      { inicio: '2026-01-05', fim: '2026-01-20' },
      { inicio: '2026-06-01', fim: '2026-06-15' },
    ];
    expect(() =>
      validarPeriodoColetivo(
        { inicio: '2026-09-01', fim: '2026-09-15' },
        existentes,
      ),
    ).toThrow('limite de 2 periodos coletivos por ano civil atingido');
  });

  it('aceita o segundo periodo no ano civil', () => {
    const existentes = [{ inicio: '2026-01-05', fim: '2026-01-20' }];
    expect(() =>
      validarPeriodoColetivo(
        { inicio: '2026-09-01', fim: '2026-09-15' },
        existentes,
      ),
    ).not.toThrow();
  });

  it('periodos de outro ano civil nao contam no limite', () => {
    const existentes = [
      { inicio: '2025-01-05', fim: '2025-01-20' },
      { inicio: '2025-06-01', fim: '2025-06-15' },
    ];
    expect(() =>
      validarPeriodoColetivo(
        { inicio: '2026-09-01', fim: '2026-09-15' },
        existentes,
      ),
    ).not.toThrow();
  });

  it('periodo que cruza a virada do ano conta no ano do inicio', () => {
    const cruzaParaDentro = [{ inicio: '2025-12-20', fim: '2026-01-10' }];
    expect(() =>
      validarPeriodoColetivo(
        { inicio: '2026-03-01', fim: '2026-03-15' },
        cruzaParaDentro,
      ),
    ).not.toThrow();
    const doisEmDois = [
      { inicio: '2025-12-20', fim: '2026-01-10' },
      { inicio: '2026-06-01', fim: '2026-06-15' },
    ];
    expect(() =>
      validarPeriodoColetivo(
        { inicio: '2026-09-01', fim: '2026-09-15' },
        doisEmDois,
      ),
    ).not.toThrow();
  });

  it('aceita periodo que cruza o ano civil desde que o ano do inicio tenha vaga', () => {
    const existentes = [{ inicio: '2026-06-01', fim: '2026-06-15' }];
    expect(() =>
      validarPeriodoColetivo(
        { inicio: '2026-12-20', fim: '2027-01-05' },
        existentes,
      ),
    ).not.toThrow();
  });

  it('recusa periodo que sobrepoe um existente, inclusive na mesma data de borda', () => {
    const existentes = [{ inicio: '2026-03-10', fim: '2026-03-20' }];
    expect(() =>
      validarPeriodoColetivo(
        { inicio: '2026-03-01', fim: '2026-03-10' },
        existentes,
      ),
    ).toThrow('periodo coletivo sobrepoe outro periodo coletivo');
  });

  it('aceita periodo encostado no dia seguinte ao existente', () => {
    const existentes = [{ inicio: '2026-03-10', fim: '2026-03-20' }];
    expect(() =>
      validarPeriodoColetivo(
        { inicio: '2026-03-21', fim: '2026-03-31' },
        existentes,
      ),
    ).not.toThrow();
  });

  it('a mensagem nao ecoa a data informada', () => {
    const erro = erroDe(() =>
      validarPeriodoColetivo({ inicio: '2026-02-30', fim: '2026-03-20' }, []),
    );
    expect(erro.message).not.toContain('2026-02-30');
  });
});

describe('prazoDoAviso', () => {
  it('recua 15 dias civis do inicio', () => {
    expect(ANTECEDENCIA_AVISO_DIAS).toBe(15);
    expect(prazoDoAviso('2026-03-16')).toBe('2026-03-01');
  });

  it('cruza a virada do ano', () => {
    expect(prazoDoAviso('2027-01-10')).toBe('2026-12-26');
  });
});

describe('pendenciasDeAviso', () => {
  const INICIO = '2026-03-16';
  const PRAZO = '2026-03-01';

  it('sem nenhum aviso: tres FALTA, nao atrasadas antes do prazo', () => {
    const pendencias = pendenciasDeAviso(
      { inicio: INICIO, ...SEM_AVISOS },
      '2026-02-28',
    );
    expect(pendencias).toEqual([
      {
        destinatario: 'MINISTERIO',
        situacao: 'FALTA',
        prazo: PRAZO,
        atrasado: false,
      },
      {
        destinatario: 'SINDICATO',
        situacao: 'FALTA',
        prazo: PRAZO,
        atrasado: false,
      },
      {
        destinatario: 'LOCAL',
        situacao: 'FALTA',
        prazo: PRAZO,
        atrasado: false,
      },
    ]);
  });

  it('FALTA no dia do prazo ainda nao esta atrasada', () => {
    const pendencias = pendenciasDeAviso(
      { inicio: INICIO, ...SEM_AVISOS },
      PRAZO,
    );
    expect(pendencias[0].atrasado).toBe(false);
  });

  it('FALTA depois do prazo continua FALTA e fica atrasada', () => {
    const pendencias = pendenciasDeAviso(
      { inicio: INICIO, ...SEM_AVISOS },
      '2026-03-02',
    );
    expect(
      pendencias.every((p) => p.situacao === 'FALTA' && p.atrasado === true),
    ).toBe(true);
  });

  it('aviso no dia do prazo e EM_DIA; um dia depois e TARDIO', () => {
    const pendencias = pendenciasDeAviso(
      {
        inicio: INICIO,
        avisoMinisterioEm: PRAZO,
        avisoSindicatoEm: '2026-03-02',
        avisoLocalEm: '2026-02-20',
      },
      '2026-03-05',
    );
    expect(pendencias).toEqual([
      { destinatario: 'MINISTERIO', situacao: 'EM_DIA', prazo: PRAZO },
      { destinatario: 'SINDICATO', situacao: 'TARDIO', prazo: PRAZO },
      { destinatario: 'LOCAL', situacao: 'EM_DIA', prazo: PRAZO },
    ]);
  });

  it('nao devolve atrasado em avisos ja registrados', () => {
    const pendencias = pendenciasDeAviso(
      { inicio: INICIO, ...SEM_AVISOS, avisoLocalEm: '2026-02-01' },
      '2026-05-01',
    );
    expect(pendencias[2]).toEqual({
      destinatario: 'LOCAL',
      situacao: 'EM_DIA',
      prazo: PRAZO,
    });
  });
});

describe('classificarVinculo', () => {
  const periodo = { inicio: '2026-03-10' };

  it('admitido depois do inicio e INELEGIVEL', () => {
    expect(
      classificarVinculo(
        { dataAdmissao: '2026-03-11', dataDesligamento: null },
        periodo,
      ),
    ).toBe('INELEGIVEL');
  });

  it('desligado antes do inicio e INELEGIVEL', () => {
    expect(
      classificarVinculo(
        { dataAdmissao: '2020-01-01', dataDesligamento: '2026-03-09' },
        periodo,
      ),
    ).toBe('INELEGIVEL');
  });

  it('desligado no proprio dia do inicio ainda e elegivel', () => {
    expect(
      classificarVinculo(
        { dataAdmissao: '2020-01-01', dataDesligamento: '2026-03-10' },
        periodo,
      ),
    ).toBe('INTEGRAL');
  });

  it('admitido exatamente no inicio nao e INELEGIVEL', () => {
    expect(
      classificarVinculo(
        { dataAdmissao: '2026-03-10', dataDesligamento: null },
        periodo,
      ),
    ).toBe('PROPORCIONAL');
  });

  it('exatamente 12 meses na data de inicio e INTEGRAL', () => {
    const vinculo = { dataAdmissao: '2025-03-10', dataDesligamento: null };
    expect(classificarVinculo(vinculo, { inicio: '2026-03-10' })).toBe(
      'INTEGRAL',
    );
  });

  it('um dia antes de 12 meses e PROPORCIONAL', () => {
    const vinculo = { dataAdmissao: '2025-03-10', dataDesligamento: null };
    expect(classificarVinculo(vinculo, { inicio: '2026-03-09' })).toBe(
      'PROPORCIONAL',
    );
  });

  it('admissao em 29/02: 12 meses caem em 28/02 do ano comum', () => {
    const vinculo = { dataAdmissao: '2024-02-29', dataDesligamento: null };
    expect(classificarVinculo(vinculo, { inicio: '2025-02-28' })).toBe(
      'INTEGRAL',
    );
    expect(classificarVinculo(vinculo, { inicio: '2025-02-27' })).toBe(
      'PROPORCIONAL',
    );
  });

  it('admissao em 01/03 de ano comum: 12 meses caem em 01/03 seguinte', () => {
    const vinculo = { dataAdmissao: '2025-03-01', dataDesligamento: null };
    expect(classificarVinculo(vinculo, { inicio: '2026-02-28' })).toBe(
      'PROPORCIONAL',
    );
    expect(classificarVinculo(vinculo, { inicio: '2026-03-01' })).toBe(
      'INTEGRAL',
    );
  });
});

describe('conflitoDeSobreposicao', () => {
  const periodo = { inicio: '2026-03-10', fim: '2026-03-20' };

  it('sem ausencias nao ha conflito', () => {
    expect(conflitoDeSobreposicao(periodo, [])).toBe(false);
  });

  it('ausencia que cruza o periodo e conflito', () => {
    expect(
      conflitoDeSobreposicao(periodo, [
        { inicio: '2026-03-15', fim: '2026-03-25' },
      ]),
    ).toBe(true);
  });

  it('ausencia que toca a primeira ou a ultima data e conflito', () => {
    expect(
      conflitoDeSobreposicao(periodo, [
        { inicio: '2026-03-01', fim: '2026-03-10' },
      ]),
    ).toBe(true);
    expect(
      conflitoDeSobreposicao(periodo, [
        { inicio: '2026-03-20', fim: '2026-03-30' },
      ]),
    ).toBe(true);
  });

  it('ausencia no dia seguinte ao fim ou na vespera do inicio nao e conflito', () => {
    expect(
      conflitoDeSobreposicao(periodo, [
        { inicio: '2026-03-21', fim: '2026-03-30' },
      ]),
    ).toBe(false);
    expect(
      conflitoDeSobreposicao(periodo, [
        { inicio: '2026-03-01', fim: '2026-03-09' },
      ]),
    ).toBe(false);
  });
});
