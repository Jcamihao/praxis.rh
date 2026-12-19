import { HttpHeaders, HttpErrorResponse } from '@angular/common/http';
import { describe, expect, it } from 'vitest';
import { paraErroApi } from './erro-api';

describe('paraErroApi', () => {
  it('429 vira ErroApi com retryAfterSegundos do cabeçalho', () => {
    const erro = new HttpErrorResponse({
      status: 429,
      statusText: 'Too Many Requests',
      headers: new HttpHeaders({ 'Retry-After': '42' }),
      error: { message: 'Muitas tentativas. Tente mais tarde.' },
    });

    expect(paraErroApi(erro)).toEqual({
      status: 429,
      mensagem: 'Muitas tentativas. Tente mais tarde.',
      retryAfterSegundos: 42,
    });
  });

  it('sem Retry-After não inventa espera', () => {
    const erro = new HttpErrorResponse({
      status: 400,
      statusText: 'Bad Request',
      error: {},
    });

    expect(paraErroApi(erro)).not.toHaveProperty('retryAfterSegundos');
  });

  it('mensagem do corpo ganha; array usa a primeira', () => {
    const erro = new HttpErrorResponse({
      status: 400,
      error: { message: ['Cargo deve ter até 80 caracteres.', 'outra'] },
    });

    expect(paraErroApi(erro).mensagem).toBe(
      'Cargo deve ter até 80 caracteres.',
    );
  });

  it('sem mensagem no corpo usa o texto padrão do estado', () => {
    const erro = new HttpErrorResponse({
      status: 403,
      statusText: 'Forbidden',
      error: null,
    });

    expect(paraErroApi(erro).mensagem).toBe(
      'Você não tem acesso a isso. Fale com o administrador.',
    );
  });

  it('falha de rede vira status 0 com mensagem própria', () => {
    expect(paraErroApi(new ErrorEvent('network'))).toEqual({
      status: 0,
      mensagem:
        'Sem conexão com o servidor. Confira a internet e tente de novo.',
    });
  });

  it('codigo do corpo (ex.: TESTE_ENCERRADO) vai junto no ErroApi', () => {
    const erro = new HttpErrorResponse({
      status: 402,
      statusText: 'Payment Required',
      error: { codigo: 'TESTE_ENCERRADO', message: 'teste encerrado' },
    });

    expect(paraErroApi(erro)).toEqual({
      status: 402,
      mensagem: 'teste encerrado',
      codigo: 'TESTE_ENCERRADO',
    });
  });
});
