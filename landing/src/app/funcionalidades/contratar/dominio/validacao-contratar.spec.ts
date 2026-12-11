import { describe, expect, it } from 'vitest';
import {
  validarAceite,
  validarCnpj,
  validarNomeResponsavel,
  validarRazaoSocial,
  validarTelefone,
} from './validacao-contratar';

describe('validação do Contratar', () => {
  it('razão social', () => {
    expect(validarRazaoSocial(' ')).toBe('Informe a razão social.');
    expect(validarRazaoSocial('ab')).toBe(
      'Razão social muito curta. Confira o nome.',
    );
    expect(validarRazaoSocial('Acme Ltda')).toBe('');
  });

  it('CNPJ', () => {
    expect(validarCnpj('')).toBe('Informe o CNPJ.');
    expect(validarCnpj('11.222')).toBe(
      'O CNPJ tem 14 números. Confira o que falta.',
    );
    expect(validarCnpj('11.222.333/0001-82')).toBe(
      'CNPJ inválido. Confira os números.',
    );
    expect(validarCnpj('11.222.333/0001-81')).toBe('');
  });

  it('nome do responsável', () => {
    expect(validarNomeResponsavel('')).toBe('Informe o nome do responsável.');
    expect(validarNomeResponsavel('Maria')).toBe('Informe nome e sobrenome.');
    expect(validarNomeResponsavel('Maria  Silva')).toBe('');
  });

  it('telefone', () => {
    expect(validarTelefone('')).toBe('Informe um telefone.');
    expect(validarTelefone('(11) 9876')).toBe(
      'Telefone incompleto. Inclua o DDD.',
    );
    expect(validarTelefone('(11) 3234-5678')).toBe('');
  });

  it('aceite', () => {
    expect(validarAceite('sim', false)).toBe(
      'Para continuar, aceite o contato.',
    );
    expect(validarAceite('sim', true)).toBe('');
  });
});
