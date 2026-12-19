import { alvoReativavel } from './regra-reativacao';

describe('alvoReativavel', () => {
  it('DESATIVADO (ativo=false com desativadoEm) pode ser reativado', () => {
    expect(alvoReativavel({ ativo: false, desativadoEm: new Date() })).toBe(
      true,
    );
  });

  it('ATIVO nao pode ser reativado', () => {
    expect(alvoReativavel({ ativo: true, desativadoEm: null })).toBe(false);
  });

  it('PENDENTE (ativo=false sem desativadoEm) nao pode ser reativado', () => {
    expect(alvoReativavel({ ativo: false, desativadoEm: null })).toBe(false);
  });
});
