import { describe, expect, it } from 'vitest';
import {
  apenasDigitos,
  formatarCnpj,
  mascararCnpj,
  validarCamposNovaEmpresa,
  validarNovaEmpresa,
} from './empresa';

describe('empresa', () => {
  it('apenasDigitos tira máscara e espaços', () => {
    expect(apenasDigitos(' 11.222.333/0001-81 ')).toBe('11222333000181');
  });

  it('formatarCnpj aplica a máscara em 14 dígitos', () => {
    expect(formatarCnpj('11222333000181')).toBe('11.222.333/0001-81');
  });

  it('formatarCnpj devolve o valor como veio quando não tem 14 dígitos', () => {
    expect(formatarCnpj('1122')).toBe('1122');
  });

  it('validarNovaEmpresa exige nome', () => {
    expect(validarNovaEmpresa({ nome: '   ', cnpj: '11222333000181' })).toBe(
      'Informe o nome da empresa.',
    );
  });

  it('validarNovaEmpresa recusa nome com mais de 120 caracteres', () => {
    expect(
      validarNovaEmpresa({ nome: 'a'.repeat(121), cnpj: '11222333000181' }),
    ).toBe('Use até 120 caracteres no nome.');
  });

  it('validarNovaEmpresa aceita CNPJ com máscara de 14 dígitos', () => {
    expect(
      validarNovaEmpresa({ nome: 'Acme', cnpj: '11.222.333/0001-81' }),
    ).toBeNull();
  });

  it('mascararCnpj monta a máscara aos poucos e corta em 14 dígitos', () => {
    expect(mascararCnpj('1')).toBe('1');
    expect(mascararCnpj('112')).toBe('11.2');
    expect(mascararCnpj('112223330')).toBe('11.222.333/0');
    expect(mascararCnpj('11222333000181')).toBe('11.222.333/0001-81');
    expect(mascararCnpj('11.222.333/0001-81999')).toBe('11.222.333/0001-81');
    expect(mascararCnpj('ab')).toBe('');
  });

  it('validarCamposNovaEmpresa separa o erro de cada campo', () => {
    expect(validarCamposNovaEmpresa({ nome: '', cnpj: '1' })).toEqual({
      nome: 'Informe o nome da empresa.',
      cnpj: 'CNPJ inválido. Confira os números.',
    });
    expect(
      validarCamposNovaEmpresa({ nome: 'Acme', cnpj: '11222333000181' }),
    ).toEqual({ nome: null, cnpj: null });
  });

  it('validarNovaEmpresa recusa CNPJ com menos de 14 dígitos', () => {
    expect(validarNovaEmpresa({ nome: 'Acme', cnpj: '1122233300018' })).toBe(
      'CNPJ inválido. Confira os números.',
    );
  });
});
