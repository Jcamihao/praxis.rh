import { describe, expect, it } from 'vitest';
import { dataLocal, validarDadosPessoais } from './dados-pessoais';

const valido = {
  cpf: '529.982.247-25',
  rg: '12.345.678-9',
  nascimento: '1990-05-17',
  endereco: 'Rua Exemplo, 100',
  telefone: '(11) 99999-0000',
};
const HOJE = '2026-12-04';

describe('validarDadosPessoais', () => {
  it('sem erros quando tudo está certo', () => {
    expect(validarDadosPessoais(valido, HOJE)).toEqual({});
  });

  it('CPF inválido diz o que fazer, sem repetir o valor', () => {
    const erros = validarDadosPessoais(
      { ...valido, cpf: '111.111.111-11' },
      HOJE,
    );
    expect(erros.cpf).toBe('CPF inválido. Confira os números.');
    expect(JSON.stringify(erros)).not.toContain('111');
  });

  it('campo vazio pede preenchimento', () => {
    const erros = validarDadosPessoais(
      { ...valido, rg: '  ', endereco: '' },
      HOJE,
    );
    expect(erros.rg).toBe('Preencha este campo.');
    expect(erros.endereco).toBe('Preencha este campo.');
    expect(erros.cpf).toBeUndefined();
  });

  it('data de nascimento no futuro é recusada; hoje passa', () => {
    expect(
      validarDadosPessoais({ ...valido, nascimento: '2026-12-05' }, HOJE)
        .nascimento,
    ).toBe('A data de nascimento não pode ser no futuro.');
    expect(
      validarDadosPessoais({ ...valido, nascimento: HOJE }, HOJE).nascimento,
    ).toBeUndefined();
  });

  it('telefone com menos de 8 ou mais de 15 dígitos é recusado', () => {
    expect(
      validarDadosPessoais({ ...valido, telefone: '1234567' }, HOJE).telefone,
    ).toBe('Telefone inválido. Confira os números.');
    expect(
      validarDadosPessoais({ ...valido, telefone: '1'.repeat(16) }, HOJE)
        .telefone,
    ).toBe('Telefone inválido. Confira os números.');
  });

  it('data que não existe no calendário ou fora do formato AAAA-MM-DD é recusada', () => {
    for (const nascimento of [
      '2026-02-30',
      '1990-13-01',
      '17/05/1990',
      '1990-5-7',
    ]) {
      expect(
        validarDadosPessoais({ ...valido, nascimento }, HOJE).nascimento,
      ).toBe('Confira a data de nascimento.');
    }
  });

  it('data antes de 1900 é recusada; 1900-01-01 passa', () => {
    expect(
      validarDadosPessoais({ ...valido, nascimento: '1899-12-31' }, HOJE)
        .nascimento,
    ).toBe('Confira a data de nascimento.');
    expect(
      validarDadosPessoais({ ...valido, nascimento: '1900-01-01' }, HOJE)
        .nascimento,
    ).toBeUndefined();
  });

  it('RG com mais de 200 caracteres é recusado', () => {
    expect(
      validarDadosPessoais({ ...valido, rg: 'x'.repeat(201) }, HOJE).rg,
    ).toBe('Use até 200 caracteres.');
  });
});

describe('dataLocal', () => {
  it('formata a data local em AAAA-MM-DD', () => {
    expect(dataLocal(new Date(2026, 11, 4, 23, 30))).toBe('2026-12-04');
    expect(dataLocal(new Date(2026, 0, 9, 0, 5))).toBe('2026-01-09');
  });
});
