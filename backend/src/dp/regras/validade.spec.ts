import {
  addMeses,
  derivarSaude,
  type AfastamentoParaValidade,
  type AsoParaValidade,
  type LinhaPeriodicidade,
  type Ocupante,
} from './validade';

// Motor puro da validade do ASO (design fase 2, task 4): relógio NR-7 semeado por
// admissional/periodico/mudanca de risco, postergacao por ferias/afastamento e gatilho de
// ASO de retorno. Relogio (hoje) sempre por parametro.

const PADRAO: LinhaPeriodicidade = {
  codigo: 'PERIODICO_PADRAO',
  mesesValidade: 24,
};

function aso(
  id: string,
  tipo: AsoParaValidade['tipo'],
  realizadaEm: string,
): AsoParaValidade {
  return { id, tipo, realizadaEm };
}

function afast(
  id: string,
  inicio: string,
  fim: string | null,
  especie: AfastamentoParaValidade['especie'] = 'AUXILIO_DOENCA',
): AfastamentoParaValidade {
  return { id, inicio, fim, especie };
}

describe('addMeses', () => {
  it('soma meses civis', () => {
    expect(addMeses('2026-01-15', 24)).toBe('2028-01-15');
    expect(addMeses('2026-11-30', 3)).toBe('2027-02-28');
  });

  it('compacta fim de mes (28 em nao bissexto, 29 em bissexto)', () => {
    expect(addMeses('2026-01-31', 1)).toBe('2026-02-28');
    expect(addMeses('2028-01-31', 1)).toBe('2028-02-29');
    expect(addMeses('2026-01-31', 12)).toBe('2027-01-31');
  });

  it('0 meses nao mexe', () => {
    expect(addMeses('2026-05-31', 0)).toBe('2026-05-31');
  });
});

describe('derivarSaude — semeadura do relogio', () => {
  it('admissional semeia 24 meses', () => {
    const r = derivarSaude(
      [aso('a1', 'ADMISSIONAL', '2026-01-10')],
      PADRAO,
      [],
      [],
      '2026-12-11',
    );
    expect(r).toMatchObject({
      asoSemeadoraId: 'a1',
      venceEm: '2028-01-10',
      adiadoPara: null,
      causaAdiamento: null,
      semAsoValido: false,
    });
  });

  it('periodica mais recente substitui a semeadora', () => {
    const r = derivarSaude(
      [
        aso('a1', 'ADMISSIONAL', '2024-01-10'),
        aso('a2', 'PERIODICO', '2026-03-05'),
      ],
      PADRAO,
      [],
      [],
      '2026-12-11',
    );
    expect(r.asoSemeadoraId).toBe('a2');
    expect(r.venceEm).toBe('2028-03-05');
  });

  it('empate de data decide por id ascendente', () => {
    const r = derivarSaude(
      [
        aso('zz', 'PERIODICO', '2026-03-05'),
        aso('aa', 'ADMISSIONAL', '2026-03-05'),
      ],
      PADRAO,
      [],
      [],
      '2026-12-11',
    );
    expect(r.asoSemeadoraId).toBe('aa');
  });

  it('retorno e demissional nao semeiam', () => {
    const r = derivarSaude(
      [
        aso('a1', 'RETORNO', '2026-05-01'),
        aso('a2', 'DEMISSIONAL', '2026-06-01'),
      ],
      PADRAO,
      [],
      [],
      '2026-12-11',
    );
    expect(r.asoSemeadoraId).toBeNull();
    expect(r.venceEm).toBeNull();
    expect(r.semAsoValido).toBe(true);
  });

  it('sem semeadora nao ha vencimento e falta ASO valido', () => {
    const r = derivarSaude([], PADRAO, [], [], '2026-12-11');
    expect(r).toMatchObject({
      asoSemeadoraId: null,
      venceEm: null,
      semAsoValido: true,
    });
  });

  it('vencimento no passado sem adiamento marca ASO invalido; no dia ainda vale', () => {
    const vencido = derivarSaude(
      [aso('a1', 'PERIODICO', '2024-06-01')],
      { codigo: 'PERIODICO_EXPOSTO', mesesValidade: 12 },
      [],
      [],
      '2026-12-11',
    );
    expect(vencido).toMatchObject({
      venceEm: '2025-06-01',
      semAsoValido: true,
    });
    const noLimite = derivarSaude(
      [aso('a1', 'PERIODICO', '2025-12-11')],
      { codigo: 'PERIODICO_EXPOSTO', mesesValidade: 12 },
      [],
      [],
      '2026-12-11',
    );
    expect(noLimite).toMatchObject({
      venceEm: '2026-12-11',
      semAsoValido: false,
    });
  });
});

describe('derivarSaude — postergacao', () => {
  const semeado = [aso('a1', 'ADMISSIONAL', '2026-01-10')];
  const ferias: Ocupante = {
    id: 'f1',
    inicio: '2028-01-03',
    fim: '2028-01-13',
    causa: 'FERIAS',
  };

  it('vencimento dentro de ferias desloca para o dia seguinte ao fim', () => {
    const r = derivarSaude(semeado, PADRAO, [ferias], [], '2026-12-11');
    expect(r).toMatchObject({
      venceEm: '2028-01-14',
      adiadoPara: '2028-01-14',
      causaAdiamento: 'FERIAS',
      semAsoValido: false,
    });
  });

  it('afastamento aberto postaerga sem data conhecida (adiadoPara nulo)', () => {
    const aberto: Ocupante = {
      id: 'af1',
      inicio: '2028-01-01',
      fim: null,
      causa: 'AFASTAMENTO',
    };
    const r = derivarSaude(semeado, PADRAO, [aberto], [], '2026-12-11');
    expect(r).toMatchObject({
      adiadoPara: null,
      causaAdiamento: 'AFASTAMENTO',
    });
    expect(r.semAsoValido).toBe(false);
  });

  it('cadeia ferias -> afastamento encadeados desloca UMA vez, para o fim da cadeia', () => {
    const cadeia: Ocupante[] = [
      ferias,
      {
        id: 'af1',
        inicio: '2028-01-14',
        fim: '2028-02-10',
        causa: 'AFASTAMENTO',
      },
    ];
    const r = derivarSaude(semeado, PADRAO, cadeia, [], '2026-12-11');
    expect(r).toMatchObject({
      venceEm: '2028-02-11',
      adiadoPara: '2028-02-11',
    });
  });

  it('gap de dois dias quebra a cadeia (desloca so ate o primeiro)', () => {
    const cadeia: Ocupante[] = [
      ferias,
      {
        id: 'af1',
        inicio: '2028-01-16',
        fim: '2028-02-10',
        causa: 'AFASTAMENTO',
      },
    ];
    const r = derivarSaude(semeado, PADRAO, cadeia, [], '2026-12-11');
    expect(r).toMatchObject({
      adiadoPara: '2028-01-14',
      causaAdiamento: 'FERIAS',
    });
  });

  it('maternidade de 120 dias nao dispara retorno mas postaerga', () => {
    const maternidade = afast('m1', '2027-12-01', '2028-03-30', 'MATERNIDADE');
    const r = derivarSaude(
      semeado,
      PADRAO,
      [
        {
          id: maternidade.id,
          inicio: maternidade.inicio,
          fim: maternidade.fim,
          causa: 'AFASTAMENTO',
        },
      ],
      [maternidade],
      '2026-12-11',
    );
    expect(r.retornoPendente).toBeNull();
    expect(r).toMatchObject({
      adiadoPara: '2028-03-31',
      causaAdiamento: 'AFASTAMENTO',
    });
  });
});

describe('derivarSaude — retorno', () => {
  const semeados = [aso('a1', 'ADMISSIONAL', '2030-01-10')];

  it('29 dias de auxilio-doenca nao disparam retorno', () => {
    const r = derivarSaude(
      semeados,
      PADRAO,
      [],
      [afast('af1', '2026-05-04', '2026-06-01')],
      '2026-12-11',
    );
    expect(r.retornoPendente).toBeNull();
  });

  it('30 dias disparam retorno no dia seguinte ao fim', () => {
    const r = derivarSaude(
      semeados,
      PADRAO,
      [],
      [afast('af1', '2026-05-03', '2026-06-01')],
      '2026-12-11',
    );
    expect(r.retornoPendente).toEqual({
      afastamentoId: 'af1',
      retornoEm: '2026-06-02',
    });
  });

  it('acidente de trabalho tambem dispara', () => {
    const r = derivarSaude(
      semeados,
      PADRAO,
      [],
      [afast('af1', '2026-05-03', '2026-06-01', 'ACIDENTE_TRABALHO')],
      '2026-12-11',
    );
    expect(r.retornoPendente?.retornoEm).toBe('2026-06-02');
  });

  it('afastamento aberto nao dispara retorno', () => {
    const r = derivarSaude(
      semeados,
      PADRAO,
      [],
      [afast('af1', '2026-05-03', null)],
      '2026-12-11',
    );
    expect(r.retornoPendente).toBeNull();
  });

  it('ASO de retorno tirado no dia satisfez (>=)', () => {
    const comRetorno = [...semeados, aso('a2', 'RETORNO', '2026-06-02')];
    const r = derivarSaude(
      comRetorno,
      PADRAO,
      [],
      [afast('af1', '2026-05-03', '2026-06-01')],
      '2026-12-11',
    );
    expect(r.retornoPendente).toBeNull();
  });

  it('ASO de retorno tirado um dia antes nao satisfez', () => {
    const antes = [...semeados, aso('a2', 'RETORNO', '2026-06-01')];
    const r = derivarSaude(
      antes,
      PADRAO,
      [],
      [afast('af1', '2026-05-03', '2026-06-01')],
      '2026-12-11',
    );
    expect(r.retornoPendente).toEqual({
      afastamentoId: 'af1',
      retornoEm: '2026-06-02',
    });
  });

  it('novo afastamento encadeado recalcula retornoEm para o fim da cadeia', () => {
    const r = derivarSaude(
      semeados,
      PADRAO,
      [],
      [
        afast('af1', '2026-05-03', '2026-06-01'),
        afast('af2', '2026-06-02', '2026-06-20', 'ACIDENTE_TRABALHO'),
      ],
      '2026-12-11',
    );
    expect(r.retornoPendente).toEqual({
      afastamentoId: 'af1',
      retornoEm: '2026-06-21',
    });
  });

  it('o mais recente em aberto de retorno manda quando ha varios disparados pendentes', () => {
    const r = derivarSaude(
      semeados,
      PADRAO,
      [],
      [
        afast('af1', '2026-01-01', '2026-02-15'),
        afast('af2', '2026-05-03', '2026-06-01'),
      ],
      '2026-12-11',
    );
    expect(r.retornoPendente).toEqual({
      afastamentoId: 'af2',
      retornoEm: '2026-06-02',
    });
  });
});
