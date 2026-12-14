import { podeMarcarPasso } from './pode-marcar-passo';

describe('podeMarcarPasso', () => {
  it.each([
    ['ADMIN', 'ADMIN', true],
    ['ADMIN', 'ANALISTA', true],
    ['ANALISTA', 'ANALISTA', true],
    ['ANALISTA', 'ADMIN', false],
  ] as const)(
    'usuario %s em passo %s -> %s',
    (papelUsuario, papelPasso, esperado) => {
      expect(podeMarcarPasso(papelUsuario, papelPasso)).toBe(esperado);
    },
  );
});
