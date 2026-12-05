import { describe, expect, it } from 'vitest';
import { apenasDigitos, formatarCnpj, validarNovaEmpresa } from './empresa';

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

  it('validarNovaEmpresa recusa CNPJ com menos de 14 dígitos', () => {
    expect(validarNovaEmpresa({ nome: 'Acme', cnpj: '1122233300018' })).toBe(
      'CNPJ inválido. Confira os números.',
    );
  });
});
