import {
  BadRequestException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { validarCampo } from './validacao';

describe('validarCampo: nome', () => {
  it('apara e aceita ate 120 caracteres', () => {
    expect(validarCampo('nome', '  Maria  ')).toBe('Maria');
  });

  it('vazio ou com 121 caracteres = 400 sem ecoar o valor', () => {
    expect(() => validarCampo('nome', '   ')).toThrow('nome invalido');
    expect(() => validarCampo('nome', 'a'.repeat(121))).toThrow(
      BadRequestException,
    );
  });
});

describe('validarCampo: telefone e rg/endereco', () => {
  it('telefone com mascara vira so digitos', () => {
    expect(validarCampo('telefone', '(11) 99999-0000')).toBe('11999990000');
  });

  it('telefone fora de 8 a 15 digitos = 400', () => {
    expect(() => validarCampo('telefone', '123')).toThrow(BadRequestException);
  });

  it('rg e endereco vazios = 400', () => {
    expect(() => validarCampo('rg', '  ')).toThrow('rg invalido');
    expect(() => validarCampo('endereco', '')).toThrow('endereco invalido');
  });
});

describe('validarCampo: nascimento', () => {
  it('formato errado = 400', () => {
    expect(() => validarCampo('nascimento', '17/05/1990')).toThrow(
      BadRequestException,
    );
  });

  it('data inexistente = 422', () => {
    expect(() => validarCampo('nascimento', '1990-02-30')).toThrow(
      UnprocessableEntityException,
    );
  });

  it('data de hoje ou futura = 422', () => {
    expect(() => validarCampo('nascimento', '2999-01-01')).toThrow(
      UnprocessableEntityException,
    );
  });

  it('data passada valida passa', () => {
    expect(validarCampo('nascimento', '1990-05-17')).toBe('1990-05-17');
  });
});

describe('validarCampo: cpf', () => {
  it('cpf com digito errado = 422 (mesma regra do candidato)', () => {
    expect(() => validarCampo('cpf', '111.111.111-11')).toThrow(
      UnprocessableEntityException,
    );
  });
});

describe('validarCampo: mensagens nao ecoam o valor', () => {
  it.each([
    ['nome', 'N'.repeat(121)],
    ['cpf', '123.456.789-00'],
    ['rg', 'R'.repeat(201)],
    ['nascimento', '1990-13-45'],
    ['nascimento', '2999-01-01'],
    ['endereco', 'E'.repeat(201)],
    ['telefone', 'ligue-9999-ABC'],
  ] as const)('%s invalido', (campo, valor) => {
    let msg = '';
    try {
      validarCampo(campo, valor);
    } catch (e) {
      msg = (e as Error).message;
    }
    expect(msg).not.toBe('');
    expect(msg).not.toContain(valor.trim().slice(0, 5) || '@@@');
  });
});
