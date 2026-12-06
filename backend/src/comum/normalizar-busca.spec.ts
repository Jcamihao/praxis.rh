import { normalizarParaBusca } from './normalizar-busca';

describe('normalizarParaBusca', () => {
  it('tira espacos das pontas, acento e diferenca de caixa', () => {
    expect(normalizarParaBusca('  JOSÉ ')).toBe('jose');
  });

  it('termo so com espacos vira vazio', () => {
    expect(normalizarParaBusca('   ')).toBe('');
  });
});
