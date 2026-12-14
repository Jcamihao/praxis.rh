import { describe, expect, it } from 'vitest';
import type { DadosFolhaSalvos } from './admissao-publica';
import {
  folhaVazia,
  formularioDe,
  formularioFolhaVazio,
  validarFormularioFolha,
  type FormularioDependente,
  type FormularioFolha,
} from './dados-folha';
import { mascararPis, pisValido } from './pis';

const HOJE = '2026-12-14';

const formularioVazio = (): FormularioFolha => ({
  pis: '',
  escolaridade: '',
  banco: { banco: '', agencia: '', conta: '', tipo: '' },
  dependentes: [],
});

const dependente: FormularioDependente = {
  nome: 'Ana Silva',
  cpf: '529.982.247-25',
  nascimento: '2015-03-10',
  parentesco: 'FILHO',
};

const comDependentes = (
  ...linhas: FormularioDependente[]
): FormularioFolha => ({
  ...formularioVazio(),
  dependentes: linhas,
});

describe('validarFormularioFolha', () => {
  it('bloco inteiro em branco é válido', () => {
    expect(validarFormularioFolha(formularioVazio(), HOJE)).toEqual({});
  });

  it('PIS com dígito verificador certo passa, mesmo com pontuação', () => {
    const erros = validarFormularioFolha(
      { ...formularioVazio(), pis: '123.45678.91-9' },
      HOJE,
    );
    expect(erros.pis).toBeUndefined();
  });

  it('PIS com dígito errado, incompleto ou repetido é recusado', () => {
    for (const pis of ['123.45678.91-0', '1234567891', '11111111111']) {
      const erros = validarFormularioFolha({ ...formularioVazio(), pis }, HOJE);
      expect(erros.pis).toBe('PIS inválido. Confira os números.');
    }
  });

  it('banco parcialmente preenchido pede os campos em branco', () => {
    const banco = { banco: '341', agencia: '', conta: '', tipo: '' };
    const erros = validarFormularioFolha({ ...formularioVazio(), banco }, HOJE);
    expect(erros.banco).toEqual({
      agencia: 'Preencha este campo.',
      conta: 'Preencha este campo.',
      tipo: 'Preencha este campo.',
    });
  });

  it('banco com código fora do formato pede conferência', () => {
    const banco = {
      banco: '34',
      agencia: '1234',
      conta: '56789',
      tipo: 'CORRENTE',
    };
    const erros = validarFormularioFolha({ ...formularioVazio(), banco }, HOJE);
    expect(erros.banco?.banco).toBe('Confira este campo.');
  });

  it('linha de dependente vazia pede para preencher ou remover', () => {
    const vazia = { nome: '', cpf: '', nascimento: '', parentesco: '' };
    const erros = validarFormularioFolha(comDependentes(vazia), HOJE);
    expect(erros.dependentes?.[0].nome).toBe('Preencha ou remova esta linha.');
  });

  it('dependente completo e válido passa', () => {
    expect(validarFormularioFolha(comDependentes(dependente), HOJE)).toEqual(
      {},
    );
  });

  it('nascimento no futuro ou antes de 1900 é recusado', () => {
    const futuro = { ...dependente, nascimento: '2027-01-01' };
    const antigo = { ...dependente, nascimento: '1899-12-31' };
    expect(
      validarFormularioFolha(comDependentes(futuro), HOJE).dependentes?.[0]
        .nascimento,
    ).toBe('A data de nascimento não pode ser no futuro.');
    expect(
      validarFormularioFolha(comDependentes(antigo), HOJE).dependentes?.[0]
        .nascimento,
    ).toBe('Confira a data de nascimento.');
  });

  it('CPF do dependente inválido é recusado', () => {
    const invalido = { ...dependente, cpf: '111' };
    const erros = validarFormularioFolha(comDependentes(invalido), HOJE);
    expect(erros.dependentes?.[0].cpf).toBe(
      'CPF inválido. Confira os números.',
    );
  });

  it('CPF repetido entre dependentes marca só o repetido', () => {
    const outra = { ...dependente, nome: 'Bia Silva' };
    const erros = validarFormularioFolha(
      comDependentes(dependente, outra),
      HOJE,
    );
    expect(erros.dependentes?.[0].cpf).toBeUndefined();
    expect(erros.dependentes?.[1].cpf).toBe('CPF repetido.');
  });

  it('o 11º dependente recebe o limite de 10', () => {
    const linhas = Array.from({ length: 11 }, () => dependente);
    const erros = validarFormularioFolha(comDependentes(...linhas), HOJE);
    expect(erros.dependentes?.[10].nome).toBe('Máximo de 10 dependentes.');
  });
});

describe('formulário da folha salva', () => {
  const salvo: DadosFolhaSalvos = {
    pis: '12345678919',
    banco: { banco: '341', agencia: '1234', conta: '56789', tipo: 'CORRENTE' },
    dependentes: [
      {
        nome: 'Ana Silva',
        cpf: '52998224725',
        nascimento: '2015-03-10',
        parentesco: 'FILHO',
      },
    ],
    escolaridade: 'MEDIO_COMPLETO',
  };

  it('converte o salvo em formulário com máscaras', () => {
    const formulario = formularioDe(salvo);
    expect(formulario.pis).toBe('123.45678.91-9');
    expect(formulario.dependentes[0].cpf).toBe('529.982.247-25');
    expect(formulario.escolaridade).toBe('MEDIO_COMPLETO');
  });

  it('sem folha salva o formulário fica em branco', () => {
    expect(formularioDe(undefined)).toEqual(formularioVazio());
  });

  it('folha é vazia quando nada foi salvo', () => {
    const nulos: DadosFolhaSalvos = {
      pis: null,
      banco: null,
      dependentes: [],
      escolaridade: null,
    };
    expect(folhaVazia(undefined)).toBe(true);
    expect(folhaVazia(nulos)).toBe(true);
    expect(folhaVazia(salvo)).toBe(false);
  });
});

describe('formularioFolhaVazio', () => {
  it('vazio só quando nenhum campo foi preenchido', () => {
    expect(formularioFolhaVazio(formularioVazio())).toBe(true);
    expect(formularioFolhaVazio({ ...formularioVazio(), pis: '1' })).toBe(
      false,
    );
    expect(
      formularioFolhaVazio({
        ...formularioVazio(),
        banco: { banco: '', agencia: '', conta: '', tipo: 'CORRENTE' },
      }),
    ).toBe(false);
    expect(formularioFolhaVazio(comDependentes(dependente))).toBe(false);
  });
});

describe('pis', () => {
  it('confere o dígito verificador', () => {
    expect(pisValido('12345678919')).toBe(true);
    expect(pisValido('12345678910')).toBe(false);
  });

  it('mascara enquanto digita', () => {
    expect(mascararPis('1234')).toBe('123.4');
    expect(mascararPis('123456789')).toBe('123.45678.9');
    expect(mascararPis('12345678919')).toBe('123.45678.91-9');
  });
});
