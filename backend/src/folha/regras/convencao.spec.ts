import { confrontar, ErroParametros, validarParametros } from './convencao';

describe('confrontar (o mais benéfico ao empregado vence)', () => {
  it('convencao maior que a lei vence', () => {
    expect(confrontar(5000, 6000)).toBe(6000);
  });

  it('sem parametro na convencao, a lei segue sozinha', () => {
    expect(confrontar(5000, undefined)).toBe(5000);
  });

  it('lei mais benéfica que a convencao nao e rebaixada', () => {
    expect(confrontar(10000, 6000)).toBe(10000);
  });

  it('limite de HE mensal: maior limite tambem e o mais benéfico', () => {
    expect(confrontar(2000, 3600)).toBe(3600);
  });

  it('piso: o maior vence', () => {
    expect(confrontar(162100, 170000)).toBe(170000);
  });
});

describe('validarParametros (fechado: chave desconhecida = 422)', () => {
  it('passa o conjunto completo', () => {
    const p = validarParametros({
      adicionalHe50Bps: 6000,
      adicionalHe100Bps: 11000,
      adicionalNoturnoBps: 2500,
      pisoSalarialCentavos: 170000,
      limiteHeMensalMinutos: 3600,
      diasAvisoPrevio: 45,
    });
    expect(p).toEqual({
      adicionalHe50Bps: 6000,
      adicionalHe100Bps: 11000,
      adicionalNoturnoBps: 2500,
      pisoSalarialCentavos: 170000,
      limiteHeMensalMinutos: 3600,
      diasAvisoPrevio: 45,
    });
  });

  it('objeto vazio e permitido (todos os parametros sao opcionais)', () => {
    expect(validarParametros({})).toEqual({});
  });

  it('chave desconhecida: 422', () => {
    expect(() =>
      validarParametros({ adicionalHe50Bps: 6000, horaExtraLivre: 1 }),
    ).toThrow(ErroParametros);
  });

  it('chaves herdadas do protótipo não são parâmetros da convenção', () => {
    expect(() => validarParametros({ constructor: 1 })).toThrow(ErroParametros);
    expect(() => validarParametros({ ['__proto__']: 1 })).toThrow(
      ErroParametros,
    );
  });

  it('valores fora da faixa ou nao-inteiros: 422', () => {
    expect(() => validarParametros({ adicionalHe50Bps: 5000.5 })).toThrow(
      ErroParametros,
    );
    expect(() => validarParametros({ adicionalHe50Bps: -1 })).toThrow(
      ErroParametros,
    );
    expect(() => validarParametros({ adicionalHe50Bps: 20001 })).toThrow(
      ErroParametros,
    );
    expect(() => validarParametros({ pisoSalarialCentavos: 0 })).toThrow(
      ErroParametros,
    );
    expect(() => validarParametros({ diasAvisoPrevio: 91 })).toThrow(
      ErroParametros,
    );
    expect(() => validarParametros({ adicionalHe50Bps: '6000' })).toThrow(
      ErroParametros,
    );
  });

  it('nada de objeto: 422', () => {
    expect(() => validarParametros([])).toThrow(ErroParametros);
    expect(() => validarParametros(null)).toThrow(ErroParametros);
    expect(() => validarParametros('{"x":1}')).toThrow(ErroParametros);
  });

  it('mensagem fixa', () => {
    expect(() => validarParametros({ x: 1 })).toThrow(
      'parametros da convencao invalidos',
    );
  });
});
