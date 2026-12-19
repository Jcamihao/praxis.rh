import { estadoDoUsuario } from './estado-usuario';

describe('estadoDoUsuario', () => {
  const AGORA = new Date('2026-12-17T12:00:00.000Z');

  it('ativo quando ativo=true', () => {
    expect(estadoDoUsuario({ ativo: true, desativadoEm: null })).toBe('ATIVO');
  });

  it('pendente quando ativo=false e sem desativadoEm', () => {
    expect(estadoDoUsuario({ ativo: false, desativadoEm: null })).toBe(
      'PENDENTE',
    );
  });

  it('desativado quando ativo=false e com desativadoEm', () => {
    expect(estadoDoUsuario({ ativo: false, desativadoEm: AGORA })).toBe(
      'DESATIVADO',
    );
  });
});
