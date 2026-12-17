import { describe, expect, it } from 'vitest';
import { temErroSenha, validarDefinicaoSenha } from './senha';

describe('validarDefinicaoSenha', () => {
  it('exige pelo menos 10 caracteres', () => {
    expect(validarDefinicaoSenha('123456789', '123456789').senha).toBeDefined();
    expect(validarDefinicaoSenha('1234567890', '1234567890')).toEqual({});
  });

  it('exige confirmação igual', () => {
    expect(validarDefinicaoSenha('1234567890', '1234567891')).toEqual({
      confirmacao: 'As senhas não são iguais.',
    });
  });

  it('temErroSenha reflete o mapa de erros', () => {
    expect(temErroSenha({})).toBe(false);
    expect(temErroSenha({ senha: 'curta' })).toBe(true);
  });
});
