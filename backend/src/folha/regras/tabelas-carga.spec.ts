import {
  ErroCargaTabela,
  paraRegistro,
  planejarCarga,
  type RegistroTabela,
  validarTabelaCarga,
} from './tabelas-carga';

// EXEMPLO FALSO, NAO USAR: todos os numeros abaixo sao ficticios, so para teste.
const FONTE = 'EXEMPLO FALSO, NAO USAR';
const INSS_FALSO = {
  tipo: 'INSS',
  de: '2099-01-01',
  ate: '2099-12-31',
  parametros: { teto: 900000 },
  faixas: [
    { ordem: 1, ateCentavos: 100000, aliquotaBps: 100, deducaoCentavos: 0 },
    { ordem: 2, ateCentavos: null, aliquotaBps: 200, deducaoCentavos: 500 },
  ],
  fonte: FONTE,
};
const MINIMO_FALSO = {
  tipo: 'MINIMO',
  de: '2099-01-01',
  ate: null,
  parametros: { valor: 100000 },
  faixas: [],
  fonte: FONTE,
};
const comAlteracao = (base: object, alteracao: object) => ({
  ...base,
  ...alteracao,
});

const erroDe = (entrada: unknown): string => {
  try {
    validarTabelaCarga(entrada);
  } catch (erro) {
    expect(erro).toBeInstanceOf(ErroCargaTabela);
    return (erro as Error).message;
  }
  throw new Error('deveria recusar');
};

describe('validarTabelaCarga', () => {
  it('aceita tabela progressiva valida', () => {
    const t = validarTabelaCarga(INSS_FALSO);
    expect(t.tipo).toBe('INSS');
    expect(t.faixas).toHaveLength(2);
    expect(t.ate).toBe('2099-12-31');
  });

  it('aceita tipo sem faixas com ate null (vigencia aberta)', () => {
    expect(validarTabelaCarga(MINIMO_FALSO).ate).toBeNull();
  });

  it('recusa tipo fora da Folha', () => {
    expect(erroDe(comAlteracao(INSS_FALSO, { tipo: 'OUTRO' }))).toContain(
      'tipo desconhecido',
    );
  });

  it('recusa data que nao existe e ate antes de de', () => {
    expect(erroDe(comAlteracao(INSS_FALSO, { de: '2099-02-30' }))).toContain(
      'de precisa',
    );
    expect(erroDe(comAlteracao(INSS_FALSO, { ate: '2098-12-31' }))).toContain(
      'ate nao pode',
    );
  });

  it('recusa fonte vazia', () => {
    expect(erroDe(comAlteracao(INSS_FALSO, { fonte: '  ' }))).toContain(
      'fonte',
    );
  });

  it('recusa faixas com ordem nao consecutiva', () => {
    const faixas = [
      { ordem: 2, ateCentavos: 100000, aliquotaBps: 100, deducaoCentavos: 0 },
      { ordem: 3, ateCentavos: null, aliquotaBps: 200, deducaoCentavos: 0 },
    ];
    expect(erroDe(comAlteracao(INSS_FALSO, { faixas }))).toContain(
      'consecutiva',
    );
  });

  it('recusa progressiva cuja ultima faixa tem teto', () => {
    const faixas = [
      { ordem: 1, ateCentavos: 100000, aliquotaBps: 100, deducaoCentavos: 0 },
      { ordem: 2, ateCentavos: 200000, aliquotaBps: 200, deducaoCentavos: 0 },
    ];
    expect(erroDe(comAlteracao(INSS_FALSO, { faixas }))).toContain('sem teto');
  });

  it('recusa tetos fora de ordem crescente', () => {
    const faixas = [
      { ordem: 1, ateCentavos: 200000, aliquotaBps: 100, deducaoCentavos: 0 },
      { ordem: 2, ateCentavos: 100000, aliquotaBps: 200, deducaoCentavos: 0 },
      { ordem: 3, ateCentavos: null, aliquotaBps: 300, deducaoCentavos: 0 },
    ];
    expect(erroDe(comAlteracao(INSS_FALSO, { faixas }))).toContain(
      'ordem crescente',
    );
  });

  it('recusa aliquota acima de 10000 bps e valor negativo', () => {
    const acima = [
      { ordem: 1, ateCentavos: null, aliquotaBps: 10001, deducaoCentavos: 0 },
    ];
    expect(erroDe(comAlteracao(INSS_FALSO, { faixas: acima }))).toContain(
      '10000',
    );
    const negativo = [
      { ordem: 1, ateCentavos: null, aliquotaBps: 1, deducaoCentavos: -1 },
    ];
    expect(erroDe(comAlteracao(INSS_FALSO, { faixas: negativo }))).toContain(
      'nao negativo',
    );
  });

  it('recusa faixas em tipo que nao as usa', () => {
    const faixas = [
      { ordem: 1, ateCentavos: null, aliquotaBps: 1, deducaoCentavos: 0 },
    ];
    expect(erroDe(comAlteracao(MINIMO_FALSO, { faixas }))).toContain(
      'nao usa faixas',
    );
  });

  it('recusa parametro obrigatorio ausente', () => {
    expect(erroDe(comAlteracao(INSS_FALSO, { parametros: {} }))).toContain(
      'parametros.teto',
    );
  });

  it('nunca ecoa o valor digitado na mensagem', () => {
    const mensagem = erroDe(
      comAlteracao(MINIMO_FALSO, {
        parametros: { valor: 'VALOR-SECRETO-123' },
      }),
    );
    expect(mensagem).not.toContain('VALOR-SECRETO-123');
  });

  it('recusa entrada que nao e objeto', () => {
    expect(erroDe([])).toContain('objeto JSON');
  });
});

describe('paraRegistro', () => {
  it('id legivel e fonte gravada junto dos parametros', () => {
    const r = paraRegistro(validarTabelaCarga(INSS_FALSO));
    expect(r.id).toBe('tabelalegal-inss-2099-01-01');
    expect(r.parametros).toEqual({ teto: 900000, fonte: FONTE });
  });
});

describe('planejarCarga', () => {
  const novo = (): RegistroTabela =>
    paraRegistro(validarTabelaCarga(INSS_FALSO));
  const existente = (
    de: string,
    ate: string | null,
    id = 'antiga',
  ): RegistroTabela => ({
    ...novo(),
    id,
    de,
    ate,
  });

  it('sem tabela do tipo: GRAVAR', () => {
    expect(planejarCarga(novo(), [])).toBe('GRAVAR');
  });

  it('mesma tabela ja carregada, com chaves em outra ordem: JA_CARREGADA', () => {
    const igual = novo();
    const reordenada = {
      ...igual,
      parametros: { fonte: FONTE, teto: 900000 },
      faixas: [...igual.faixas].reverse(),
    };
    expect(planejarCarga(igual, [reordenada])).toBe('JA_CARREGADA');
  });

  it('mesmo inicio com conteudo diferente: erro', () => {
    const diferente = { ...novo(), parametros: { teto: 1, fonte: FONTE } };
    expect(() => planejarCarga(novo(), [diferente])).toThrow(ErroCargaTabela);
  });

  it('sucessora que comeca no dia seguinte ao fim: GRAVAR', () => {
    const antiga = existente('2098-01-01', '2098-12-31');
    expect(planejarCarga(novo(), [antiga])).toBe('GRAVAR');
  });

  it('comeca no proprio ultimo dia da antiga: erro de sobreposicao', () => {
    const antiga = existente('2098-01-01', '2099-01-01');
    expect(() => planejarCarga(novo(), [antiga])).toThrow('sobreposta');
  });

  it('antiga com vigencia aberta a partir de data anterior: erro de vigencia aberta', () => {
    const antiga = existente('2098-01-01', null);
    expect(() => planejarCarga(novo(), [antiga])).toThrow('vigencia aberta');
  });

  it('tabela anterior a aberta que termina antes dela: GRAVAR', () => {
    const aberta = existente('2100-01-01', null);
    expect(planejarCarga(novo(), [aberta])).toBe('GRAVAR');
  });

  it('ignora tabelas de outro tipo', () => {
    const outroTipo = { ...existente('2099-01-01', null), tipo: 'MINIMO' };
    expect(planejarCarga(novo(), [outroTipo])).toBe('GRAVAR');
  });
});
