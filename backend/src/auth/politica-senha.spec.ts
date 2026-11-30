import { UnprocessableEntityException } from '@nestjs/common';
import { validarSenha } from './politica-senha';

// Motivo do erro, para os testes de politica (422 com `motivo`).
function motivoDe(senha: string, ctx: { email?: string; nome?: string } = {}) {
  try {
    validarSenha(senha, ctx);
  } catch (e) {
    expect(e).toBeInstanceOf(UnprocessableEntityException);
    return (e as UnprocessableEntityException).getResponse() as {
      motivo: string;
    };
  }
  return null;
}

describe('validarSenha', () => {
  it('recusa senha curta (menos de 10 caracteres) com motivo CURTA', () => {
    expect(motivoDe('abc1Xy')).toMatchObject({ motivo: 'CURTA' });
  });

  it('recusa senha comum da lista com motivo COMUM', () => {
    expect(motivoDe('Senha1234!')).toMatchObject({ motivo: 'COMUM' });
  });

  it('recusa senha que contem o e-mail ou o nome com motivo PESSOAL', () => {
    expect(
      motivoDe('ana.silva-x9Qz', { email: 'ana.silva@escritorio.com' }),
    ).toMatchObject({ motivo: 'PESSOAL' });
    expect(
      motivoDe('mariaqqzz-9Tk', { nome: 'Maria Quintana', email: 'x@y.com' }),
    ).toMatchObject({ motivo: 'PESSOAL' });
  });

  it('recusa senha repetida ou sequencia com motivo REPETIDA', () => {
    expect(motivoDe('abababababab')).toMatchObject({ motivo: 'REPETIDA' });
    expect(motivoDe('1234567890')).toMatchObject({ motivo: 'REPETIDA' });
  });

  it('aceita senha longa e forte (frase com digitos)', () => {
    expect(motivoDe('cavalo-azul-7-mesa')).toBeNull();
  });

  it('nao vaza a senha na mensagem do erro', () => {
    const senha = 'abababababab';
    const corpo = JSON.stringify(motivoDe(senha));
    expect(corpo).not.toContain(senha);
  });
});
