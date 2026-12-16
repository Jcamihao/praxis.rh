import { somarDias } from '../../comum/datas';
import {
  dentroDaJanela,
  janelaDiasNaoUteis,
  mesVizinho,
  obrigacoesDoMes,
  vencimentoDaObrigacao,
  vencimentosMensais,
  type Obrigacao,
} from './obrigacoes';

const FGTS: Obrigacao = {
  codigo: 'FGTS',
  rotulo: 'FGTS',
  regra: { tipo: 'DIA_DO_MES_SEGUINTE', dia: 20 },
};
const DCTFWEB: Obrigacao = {
  codigo: 'DCTFWEB',
  rotulo: 'DCTFWeb',
  regra: { tipo: 'DIA_DO_MES_SEGUINTE', dia: 15 },
};
const AVISO_FERIAS: Obrigacao = {
  codigo: 'AVISO_FERIAS',
  rotulo: 'Aviso de ferias',
  regra: { tipo: 'DIAS_ANTES_DO_GOZO', dias: 30 },
};

describe('vencimentoDaObrigacao (dia fixo do mes seguinte)', () => {
  it('antecipa domingo 20/12/2026 para sexta 18/12', () => {
    expect(vencimentoDaObrigacao(FGTS.regra, { ano: 2026, mes: 11 }, [])).toBe(
      '2026-12-18',
    );
  });

  it('com 18/12 nao util, antecipa para quinta 17/12', () => {
    expect(
      vencimentoDaObrigacao(FGTS.regra, { ano: 2026, mes: 11 }, ['2026-12-18']),
    ).toBe('2026-12-17');
  });

  it('dia 19 em sabado antecipa para sexta 18', () => {
    expect(
      vencimentoDaObrigacao(
        { tipo: 'DIA_DO_MES_SEGUINTE', dia: 19 },
        { ano: 2026, mes: 11 },
        [],
      ),
    ).toBe('2026-12-18');
  });

  it('dia 15 em feriado antecipa para segunda 14/12', () => {
    expect(
      vencimentoDaObrigacao(DCTFWEB.regra, { ano: 2026, mes: 11 }, [
        '2026-12-15',
      ]),
    ).toBe('2026-12-14');
  });

  it('virada de ano: referencia dezembro cai em janeiro', () => {
    expect(vencimentoDaObrigacao(FGTS.regra, { ano: 2026, mes: 12 }, [])).toBe(
      '2027-01-20',
    );
  });

  it('mais de 31 dias nao uteis seguidos falha alto (sem laco infinito)', () => {
    const feriados: string[] = [];
    for (let i = 0; i < 60; i++) feriados.push(somarDias('2026-12-18', -i));
    expect(() =>
      vencimentoDaObrigacao(FGTS.regra, { ano: 2026, mes: 11 }, feriados),
    ).toThrow('sem dia util dentro do limite de recuo');
  });
});

describe('vencimentoDaObrigacao (dias antes do gozo)', () => {
  it('30 dias antes de 01/02/2027 (sabado 02/01) antecipa para 01/01/2027', () => {
    expect(
      vencimentoDaObrigacao(
        AVISO_FERIAS.regra,
        { gozoInicio: '2027-02-01' },
        [],
      ),
    ).toBe('2027-01-01');
  });

  it('com 01/01/2027 nao util, antecipa para 31/12/2026', () => {
    expect(
      vencimentoDaObrigacao(AVISO_FERIAS.regra, { gozoInicio: '2027-02-01' }, [
        '2027-01-01',
      ]),
    ).toBe('2026-12-31');
  });

  it('regra de dias nao aceita referencia mensal', () => {
    expect(() =>
      vencimentoDaObrigacao(AVISO_FERIAS.regra, { ano: 2026, mes: 12 }, []),
    ).toThrow('regra de gozo exige data de gozo');
  });
});

describe('obrigacoesDoMes', () => {
  it('lista os vencimentos do mes civil de hoje, em ordem de data', () => {
    expect(
      obrigacoesDoMes([FGTS, DCTFWEB, AVISO_FERIAS], '2026-12-16', []),
    ).toEqual([
      { codigo: 'DCTFWEB', rotulo: 'DCTFWeb', venceEm: '2026-12-15' },
      { codigo: 'FGTS', rotulo: 'FGTS', venceEm: '2026-12-18' },
    ]);
  });

  it('feriado dia 15 conta mesmo com hoje no fim do mes (dnu do intervalo do mes)', () => {
    expect(obrigacoesDoMes([DCTFWEB], '2026-12-28', ['2026-12-15'])).toEqual([
      { codigo: 'DCTFWEB', rotulo: 'DCTFWeb', venceEm: '2026-12-14' },
    ]);
  });

  it('sem obrigacoes devolve vazio', () => {
    expect(obrigacoesDoMes([], '2026-12-16', [])).toEqual([]);
  });
});

describe('janela, intervalo de feriados e vizinhanca de meses', () => {
  it('dentroDaJanela cobre hoje ate hoje + 7 dias, sem vencido', () => {
    expect(dentroDaJanela('2026-12-16', '2026-12-16')).toBe(true);
    expect(dentroDaJanela('2026-12-23', '2026-12-16')).toBe(true);
    expect(dentroDaJanela('2026-12-24', '2026-12-16')).toBe(false);
    expect(dentroDaJanela('2026-12-15', '2026-12-16')).toBe(false);
  });

  it('janelaDiasNaoUteis vai do dia 1 do mes menos 10 ate o ultimo dia do mes', () => {
    expect(janelaDiasNaoUteis('2026-12-28')).toEqual([
      '2026-11-21',
      '2026-12-31',
    ]);
    expect(janelaDiasNaoUteis('2026-02-10')).toEqual([
      '2026-01-22',
      '2026-02-28',
    ]);
  });

  it('mesVizinho atravessa o ano nos dois sentidos', () => {
    expect(mesVizinho({ ano: 2026, mes: 1 }, -1)).toEqual({
      ano: 2025,
      mes: 12,
    });
    expect(mesVizinho({ ano: 2026, mes: 12 }, 1)).toEqual({
      ano: 2027,
      mes: 1,
    });
  });

  it('vencimentosMensais ignora regra de gozo', () => {
    const lista = vencimentosMensais(
      [FGTS, AVISO_FERIAS],
      [{ ano: 2026, mes: 11 }],
      [],
    );
    expect(lista.map((v) => v.codigo)).toEqual(['FGTS']);
  });
});
