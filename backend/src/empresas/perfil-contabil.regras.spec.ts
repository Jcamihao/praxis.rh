import {
  alteracaoVazia,
  aplicarAlteracao,
  camposAlterados,
  grauRiscoValido,
  houveMudanca,
  normalizarAlteracao,
  normalizarFap,
  type PerfilContabil,
} from './perfil-contabil.regras';

const ATUAL: PerfilContabil = {
  regimeTributario: 'SIMPLES',
  grauRisco: 2,
  fap: '1.0000',
  convencaoPadraoId: null,
};

describe('normalizarFap', () => {
  it('aceita zero a esquerda e normaliza: "01.5" vira 1.5000 e "00.5" vira 0.5000', () => {
    expect(normalizarFap('01.5')).toBe('1.5000');
    expect(normalizarFap('00.5')).toBe('0.5000');
  });

  it.each([
    ['0.5', '0.5000'],
    [0.5, '0.5000'],
    ['2', '2.0000'],
    [2, '2.0000'],
    ['2.0000', '2.0000'],
    ['1.2345', '1.2345'],
    [' 1.5 ', '1.5000'],
  ])('aceita %p e grava como %p', (entrada, esperado) => {
    expect(normalizarFap(entrada)).toBe(esperado);
  });

  it.each([
    '1.00001',
    '0.4999',
    0.4999,
    '2.0001',
    2.0001,
    '5',
    '0',
    '1.23456',
    1.23456,
    '1e0',
    '-1',
    '',
    'abc',
    NaN,
    Infinity,
    null,
    undefined,
    true,
  ])('recusa %p', (entrada) => {
    expect(normalizarFap(entrada)).toBeNull();
  });
});

describe('grauRiscoValido', () => {
  it.each([
    [0, false],
    [1, true],
    [2, true],
    [3, true],
    [4, false],
    [1.5, false],
    ['2', false],
    [null, false],
  ])('grauRisco %p vale %p', (valor, esperado) => {
    expect(grauRiscoValido(valor)).toBe(esperado);
  });
});

describe('aplicarAlteracao', () => {
  it('campo ausente (undefined) mantem o valor atual', () => {
    expect(aplicarAlteracao(ATUAL, {})).toEqual(ATUAL);
  });

  it('null limpa o campo', () => {
    expect(aplicarAlteracao(ATUAL, { grauRisco: null }).grauRisco).toBeNull();
  });

  it('null limpa fap e convencao padrao', () => {
    const com = { ...ATUAL, fap: '1.0000', convencaoPadraoId: 'c1' };
    expect(
      aplicarAlteracao(com, { fap: null, convencaoPadraoId: null }),
    ).toEqual({ ...com, fap: null, convencaoPadraoId: null });
  });

  it('valor novo substitui o atual', () => {
    expect(
      aplicarAlteracao(ATUAL, { regimeTributario: 'OUTRO', fap: '0.5000' }),
    ).toEqual({ ...ATUAL, regimeTributario: 'OUTRO', fap: '0.5000' });
  });
});

describe('houveMudanca', () => {
  it('mesmos valores nao sao mudanca', () => {
    expect(houveMudanca(ATUAL, { ...ATUAL })).toBe(false);
  });

  it('null para null nao e mudanca', () => {
    const vazio: PerfilContabil = {
      regimeTributario: null,
      grauRisco: null,
      fap: null,
      convencaoPadraoId: null,
    };
    expect(
      houveMudanca(vazio, aplicarAlteracao(vazio, { grauRisco: null })),
    ).toBe(false);
  });

  it('troca de convencao padrao e mudanca', () => {
    expect(
      houveMudanca(ATUAL, aplicarAlteracao(ATUAL, { convencaoPadraoId: 'c1' })),
    ).toBe(true);
  });

  it('um campo diferente e mudanca', () => {
    expect(houveMudanca(ATUAL, aplicarAlteracao(ATUAL, { grauRisco: 3 }))).toBe(
      true,
    );
  });
});

describe('camposAlterados', () => {
  it('devolve so o campo que mudou', () => {
    expect(
      camposAlterados(ATUAL, aplicarAlteracao(ATUAL, { grauRisco: 3 })),
    ).toEqual({
      grauRisco: 3,
    });
  });

  it('sem mudanca devolve objeto vazio', () => {
    expect(camposAlterados(ATUAL, { ...ATUAL })).toEqual({});
  });

  it('null em campo preenchido devolve null para gravar a limpeza', () => {
    expect(
      camposAlterados(ATUAL, aplicarAlteracao(ATUAL, { fap: null })),
    ).toEqual({
      fap: null,
    });
  });
});

describe('alteracaoVazia', () => {
  it('nenhum campo informado e vazia', () => {
    expect(alteracaoVazia({})).toBe(true);
  });

  it('null em um campo ja e informado', () => {
    expect(alteracaoVazia({ fap: null })).toBe(false);
  });
});

describe('normalizarAlteracao', () => {
  it('preserva ausente e null, e normaliza o fap', () => {
    expect(normalizarAlteracao({ fap: 0.5, grauRisco: null })).toEqual({
      fap: '0.5000',
      grauRisco: null,
    });
  });

  it('fap invalido nao passa', () => {
    expect(() => normalizarAlteracao({ fap: '1.23456' })).toThrow(
      'fap invalido',
    );
  });
});
