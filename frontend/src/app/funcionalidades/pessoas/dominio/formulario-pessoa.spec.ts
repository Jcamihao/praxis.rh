import { describe, expect, it } from 'vitest';
import type { DadosPessoais } from './cadastro';
import {
  digitosDe,
  haErros,
  mascararCpf,
  mascararTelefone,
  validarCadastro,
  validarEdicaoDados,
  validarVinculoForm,
} from './formulario-pessoa';

const VINCULO_OK = {
  empresaClienteId: 'e1',
  cargo: 'Analista',
  area: 'RH',
  admissao: '04/01/2027',
  desligamento: '',
};

describe('máscaras', () => {
  it('CPF vai ganhando pontos e traço, e corta em 11 dígitos', () => {
    expect(mascararCpf('3905')).toBe('390.5');
    expect(mascararCpf('39053344705999')).toBe('390.533.447-05');
  });

  it('telefone vai ganhando DDD e hífen', () => {
    expect(mascararTelefone('')).toBe('');
    expect(mascararTelefone('11')).toBe('(11');
    expect(mascararTelefone('1197733')).toBe('(11) 97733');
    expect(mascararTelefone('11977332190')).toBe('(11) 97733-2190');
  });

  it('digitosDe tira tudo que não é número', () => {
    expect(digitosDe('(11) 97733-2190')).toBe('11977332190');
  });
});

describe('validarCadastro', () => {
  it('nome e CPF são obrigatórios; telefone vazio passa', () => {
    expect(validarCadastro({ nome: ' ', cpf: '', telefone: '' })).toEqual({
      nome: 'Escreva o nome.',
      cpf: 'CPF inválido. Confira os números.',
    });
    expect(
      validarCadastro({ nome: 'Ana', cpf: '390.533.447-05', telefone: '' }),
    ).toEqual({});
  });

  it('telefone preenchido precisa de 10 dígitos ou mais', () => {
    const e = validarCadastro({
      nome: 'Ana',
      cpf: '39053344705',
      telefone: '(11) 9773',
    });
    expect(e['telefone']).toBe(
      'Telefone incompleto. Confira o DDD e o número.',
    );
  });
});

describe('validarVinculoForm', () => {
  it('aceita um vínculo completo', () => {
    expect(haErros(validarVinculoForm(VINCULO_OK))).toBe(false);
  });

  it('pede empresa, cargo, área e admissão', () => {
    const e = validarVinculoForm({
      empresaClienteId: '',
      cargo: '',
      area: ' ',
      admissao: '',
      desligamento: '',
    });
    expect(e).toEqual({
      empresaClienteId: 'Escolha a empresa.',
      cargo: 'Escreva o cargo.',
      area: 'Escreva a área.',
      admissao: 'Informe a data de admissão.',
    });
  });

  it('data que não existe é inválida', () => {
    const e = validarVinculoForm({ ...VINCULO_OK, admissao: '31/02/2027' });
    expect(e['admissao']).toBe('Data inválida. Use dd/mm/aaaa.');
  });

  it('desligamento antes da admissão é recusado; no mesmo dia passa', () => {
    expect(
      validarVinculoForm({ ...VINCULO_OK, desligamento: '03/01/2027' })[
        'desligamento'
      ],
    ).toBe('O desligamento precisa ser depois da admissão.');
    expect(
      validarVinculoForm({ ...VINCULO_OK, desligamento: '04/01/2027' }),
    ).toEqual({});
    expect(
      validarVinculoForm({ ...VINCULO_OK, desligamento: '99/99/2027' })[
        'desligamento'
      ],
    ).toBe('Data inválida. Use dd/mm/aaaa.');
  });
});

describe('validarEdicaoDados', () => {
  const atual: DadosPessoais = {
    nome: 'Lucas',
    cpf: '52998224725',
    rg: null,
    nascimento: null,
    endereco: null,
    telefone: '11984123307',
  };
  const novo = {
    nome: 'Lucas',
    cpf: '529.982.247-25',
    telefone: '(11) 98412-3307',
    rg: '',
    nascimento: '',
    endereco: '',
  };

  it('sem mudança não tem erro (campo que nunca teve valor pode ficar vazio)', () => {
    expect(validarEdicaoDados(atual, novo)).toEqual({});
  });

  it('dado já salvo não pode ficar vazio', () => {
    const e = validarEdicaoDados(atual, { ...novo, telefone: '' });
    expect(e['telefone']).toBe(
      'Este dado já foi salvo e não pode ficar vazio.',
    );
  });

  it('confere CPF, telefone e nascimento preenchidos', () => {
    const e = validarEdicaoDados(atual, {
      ...novo,
      cpf: '123',
      telefone: '123',
      nascimento: '40/01/2000',
    });
    expect(e['cpf']).toBe('CPF inválido. Confira os números.');
    expect(e['telefone']).toBe(
      'Telefone incompleto. Confira o DDD e o número.',
    );
    expect(e['nascimento']).toBe('Data inválida. Use dd/mm/aaaa.');
  });
});
