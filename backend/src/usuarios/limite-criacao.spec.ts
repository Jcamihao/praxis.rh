import {
  LIMITE_USUARIOS_CRIADOS_POR_HORA,
  passouDoLimiteDeCriacao,
} from './limite-criacao';

describe('passouDoLimiteDeCriacao', () => {
  it('limite de 20 por hora por escritorio', () => {
    expect(LIMITE_USUARIOS_CRIADOS_POR_HORA).toBe(20);
  });

  it.each([
    [0, false],
    [19, false],
    [20, true],
    [21, true],
  ])('com %i criados na janela -> bloqueado=%s', (criados, bloqueado) => {
    expect(passouDoLimiteDeCriacao(criados)).toBe(bloqueado);
  });
});
