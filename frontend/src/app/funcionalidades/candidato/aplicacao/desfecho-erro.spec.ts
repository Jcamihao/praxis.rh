import { describe, expect, it } from 'vitest';
import type { ErroApi } from '../../../nucleo/http/erro-api';
import { desfechoDoErro } from './desfecho-erro';

const erro = (
  status: number,
  mensagem = '',
  retryAfterSegundos?: number,
): ErroApi => ({
  status,
  mensagem,
  ...(retryAfterSegundos ? { retryAfterSegundos } : {}),
});

describe('desfechoDoErro', () => {
  it('404 em qualquer chamada vira link inválido, sem motivo', () => {
    expect(desfechoDoErro(erro(404, 'link invalido'), 'abrir')).toEqual({
      tipo: 'LINK_INVALIDO',
    });
    expect(desfechoDoErro(erro(404, 'nao encontrado'), 'enviar')).toEqual({
      tipo: 'LINK_INVALIDO',
    });
  });

  it('409 admissao fechada vira fechada; outro 409 vira mensagem', () => {
    expect(desfechoDoErro(erro(409, 'admissao fechada'), 'salvar')).toEqual({
      tipo: 'FECHADA',
    });
    expect(
      desfechoDoErro(erro(409, 'documento ja aprovado'), 'enviar'),
    ).toEqual({
      tipo: 'MENSAGEM',
      mensagem: 'Não foi possível enviar agora. Fale com o RH.',
    });
  });

  it('429 mostra a espera do Retry-After', () => {
    expect(desfechoDoErro(erro(429, '', 30), 'enviar')).toEqual({
      tipo: 'MENSAGEM',
      mensagem: 'Muitas tentativas. Tente de novo em 30 segundos.',
    });
  });

  it('5xx e rede mostram o texto de tentar de novo de cada ação', () => {
    expect(desfechoDoErro(erro(500), 'abrir')).toEqual({
      tipo: 'MENSAGEM',
      mensagem: 'Não foi possível abrir agora. Tente de novo.',
    });
    expect(desfechoDoErro(erro(0), 'salvar')).toEqual({
      tipo: 'MENSAGEM',
      mensagem: 'Não foi possível salvar agora. Tente de novo.',
    });
    expect(desfechoDoErro(erro(503), 'enviar')).toEqual({
      tipo: 'MENSAGEM',
      mensagem: 'Não foi possível enviar agora. Tente de novo.',
    });
  });

  it('413 e 415 usam os textos de TELAS-R1 2.5', () => {
    expect(desfechoDoErro(erro(413), 'enviar')).toEqual({
      tipo: 'MENSAGEM',
      mensagem: 'Arquivo maior que 5 MB. Envie um arquivo menor.',
    });
    expect(desfechoDoErro(erro(415), 'enviar')).toEqual({
      tipo: 'MENSAGEM',
      mensagem: 'Formato não aceito. Envie PDF, JPG ou PNG.',
    });
  });

  it('422 de CPF e de data têm texto próprio, sem eco do valor', () => {
    expect(desfechoDoErro(erro(422, 'cpf invalido'), 'salvar')).toEqual({
      tipo: 'MENSAGEM',
      mensagem: 'CPF inválido. Confira os números.',
    });
    expect(desfechoDoErro(erro(422, 'data invalida'), 'salvar')).toEqual({
      tipo: 'MENSAGEM',
      mensagem: 'Confira a data de nascimento.',
    });
  });

  it('400 de arquivo vazio e de dados genéricos', () => {
    expect(desfechoDoErro(erro(400), 'enviar')).toEqual({
      tipo: 'MENSAGEM',
      mensagem: 'Arquivo vazio. Escolha outro.',
    });
    expect(desfechoDoErro(erro(400), 'salvar')).toEqual({
      tipo: 'MENSAGEM',
      mensagem: 'Confira os dados e tente de novo.',
    });
  });
});
