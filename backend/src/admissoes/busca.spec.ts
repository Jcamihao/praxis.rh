import { combinaTermo, TETO_BUSCA } from './busca';

describe('combinaTermo', () => {
  it('acha pelo nome do candidato sem acento', () => {
    expect(combinaTermo('jose', 'José Silva', 'Acme')).toBe(true);
  });

  it('acha pela caixa e pelo acento do termo', () => {
    expect(combinaTermo('JOSÉ', 'jose silva', 'Acme')).toBe(true);
  });

  it('acha pelo nome da empresa sem diferenca de caixa', () => {
    expect(combinaTermo('acme', 'José', 'ACME Ltda')).toBe(true);
  });

  it('termo vazio acha tudo', () => {
    expect(combinaTermo('', 'x', 'y')).toBe(true);
  });

  it('termo so com espacos acha tudo', () => {
    expect(combinaTermo('   ', 'x', 'y')).toBe(true);
  });

  it('sem correspondencia no nome nem na empresa: falso', () => {
    expect(combinaTermo('zzz', 'José', 'Acme')).toBe(false);
  });
});

describe('TETO_BUSCA', () => {
  it('e 500 linhas lidas por busca', () => {
    expect(TETO_BUSCA).toBe(500);
  });
});
