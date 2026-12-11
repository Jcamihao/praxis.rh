import { ESPECIES_AFASTAMENTO, LinhaPrazo, prazoCorrente } from './prazos';

// Golden do MOS (spec DP, bloco D) com tabela e datas injetadas — nenhum banco aqui.
// VenceEm sempre em dia civil ISO; o "hoje" nao muda a selecao, so existe no chamador.
const TABELA: LinhaPrazo[] = [
  {
    codigo: 'CONCESSAO_MAIOR_15',
    descricao: 'Concessao acima de 15 dias: ate o dia 16 da ocorrencia',
    calc: 'DIA_16_DA_OCORRENCIA',
    janelaDias: null,
  },
  {
    codigo: 'CONCESSAO_ATE_15',
    descricao: 'Concessao ate 15 dias: ate o dia 15 do mes seguinte',
    calc: 'DIA_15_MES_SEGUINTE',
    janelaDias: null,
  },
  {
    codigo: 'SOMATORIO_60',
    descricao: 'Somatorio de 60 dias: ate o dia 15 do mes seguinte ao retorno',
    calc: 'DIA_15_MES_SEGUINTE',
    janelaDias: 60,
  },
  {
    codigo: 'NOVA_DOENCA_NO_PRAZO',
    descricao: 'Retorno com nova doenga no prazo: ate o primeiro dia do evento',
    calc: 'PRIMEIRO_DIA_DO_EVENTO',
    janelaDias: 60,
  },
  {
    codigo: 'FIM_AFASTAMENTO',
    descricao: 'Fim de afastamento: ate o dia 15 do mes seguinte ao retorno',
    calc: 'DIA_15_MES_SEGUINTE',
    janelaDias: null,
  },
];

const semRegra = {
  especie: 'AUXILIO_DOENCA' as (typeof ESPECIES_AFASTAMENTO)[number],
  inicio: '2026-03-05',
  fim: null,
  diasAcumulados: 0,
  novaDoencaAposRetorno: null,
  retornoEm: null,
};

describe('prazoCorrente — selecao da regra', () => {
  it('aberto com mais de 15 dias acumulados: concessao acima de 15', () => {
    const r = prazoCorrente({ ...semRegra, diasAcumulados: 20 }, TABELA);
    expect(r).toEqual({
      codigo: 'CONCESSAO_MAIOR_15',
      descricao: 'Concessao acima de 15 dias: ate o dia 16 da ocorrencia',
      venceEm: '2026-03-20',
    });
  });

  it('aberto com ate 15 dias: concessao ate 15, dia 15 do mes seguinte', () => {
    const r = prazoCorrente({ ...semRegra, diasAcumulados: 15 }, TABELA);
    expect(r?.codigo).toBe('CONCESSAO_ATE_15');
    expect(r?.venceEm).toBe('2026-04-15');
  });

  it('aberto sem dias acumulados ainda conta a concessao ate 15', () => {
    expect(prazoCorrente(semRegra, TABELA)?.codigo).toBe('CONCESSAO_ATE_15');
  });

  it('fechado sem nada especial: fim de afastamento no dia 15 do mes seguinte ao retorno', () => {
    const r = prazoCorrente(
      {
        ...semRegra,
        diasAcumulados: 30,
        fim: '2026-05-10',
        retornoEm: '2026-05-10',
      },
      TABELA,
    );
    expect(r).toEqual({
      codigo: 'FIM_AFASTAMENTO',
      descricao: 'Fim de afastamento: ate o dia 15 do mes seguinte ao retorno',
      venceEm: '2026-06-15',
    });
  });

  it('somatorio chegou em 60 dias acumulados: rege a linha do somatorio', () => {
    const r = prazoCorrente(
      {
        ...semRegra,
        diasAcumulados: 75,
        fim: '2026-05-10',
        retornoEm: '2026-05-10',
      },
      TABELA,
    );
    expect(r?.codigo).toBe('SOMATORIO_60');
    expect(r?.venceEm).toBe('2026-06-15');
  });

  it('nova doenca dentro da janela do retorno: vence no primeiro dia do evento', () => {
    const r = prazoCorrente(
      {
        ...semRegra,
        diasAcumulados: 30,
        fim: '2026-05-10',
        retornoEm: '2026-05-10',
        novaDoencaAposRetorno: '2026-06-01',
      },
      TABELA,
    );
    expect(r?.codigo).toBe('NOVA_DOENCA_NO_PRAZO');
    expect(r?.venceEm).toBe('2026-06-01');
  });

  it('nova doenca fora da janela de 60 dias: e o fim de afastamento que rege', () => {
    const r = prazoCorrente(
      {
        ...semRegra,
        diasAcumulados: 30,
        fim: '2026-05-10',
        retornoEm: '2026-05-10',
        novaDoencaAposRetorno: '2026-08-01',
      },
      TABELA,
    );
    expect(r?.codigo).toBe('FIM_AFASTAMENTO');
  });

  it('virada de ano: dia 16 da ocorrencia e dia 15 do mes seguinte passam de ano', () => {
    expect(
      prazoCorrente(
        { ...semRegra, inicio: '2026-12-20', diasAcumulados: 20 },
        TABELA,
      )?.venceEm,
    ).toBe('2027-01-04');
    expect(
      prazoCorrente(
        { ...semRegra, inicio: '2026-12-20', diasAcumulados: 10 },
        TABELA,
      )?.venceEm,
    ).toBe('2027-01-15');
  });

  it('fim sem retorno informado: a data do fim faz as vezes do retorno', () => {
    const r = prazoCorrente(
      { ...semRegra, diasAcumulados: 30, fim: '2026-05-10' },
      TABELA,
    );
    expect(r?.venceEm).toBe('2026-06-15');
  });

  it('tabela sem a linha da regra escolhida: null (sem regra aplicavel)', () => {
    expect(prazoCorrente(semRegra, [])).toBeNull();
    expect(
      prazoCorrente({ ...semRegra, diasAcumulados: 20 }, [
        TABELA[1],
        TABELA[4],
      ]),
    ).toBeNull();
  });
});

describe('ESPECIES_AFASTAMENTO', () => {
  it('fecha em AUXILIO_DOENCA, ACIDENTE_TRABALHO, MATERNIDADE e OUTRA', () => {
    expect([...ESPECIES_AFASTAMENTO]).toEqual([
      'AUXILIO_DOENCA',
      'ACIDENTE_TRABALHO',
      'MATERNIDADE',
      'OUTRA',
    ]);
  });
});
