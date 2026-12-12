import { describe, expect, it } from 'vitest';
import {
  LIMITE_ITENS_MODELO,
  codificarTipo,
  validarItens,
  validarModelo,
  validarNovoItem,
} from './modelo-documentos';

const itens = (quantidade: number) =>
  Array.from({ length: quantidade }, (_, i) => ({
    tipo: `DOC_${i}`,
    obrigatorio: true,
  }));

describe('validarModelo', () => {
  it('aceita até 20 tipos distintos', () => {
    expect(LIMITE_ITENS_MODELO).toBe(20);
    expect(validarModelo(itens(20))).toBeNull();
  });

  it('recusa 21 itens com a mensagem do limite', () => {
    expect(validarModelo(itens(21))).toBe('Use no máximo 20 itens no modelo.');
  });

  it('recusa lista vazia', () => {
    expect(validarModelo([])).toBe(
      'Adicione pelo menos um documento ao modelo.',
    );
  });

  it('recusa tipo repetido sem repetir o valor digitado', () => {
    expect(
      validarModelo([
        { tipo: 'CPF', obrigatorio: true },
        { tipo: 'CPF', obrigatorio: false },
      ]),
    ).toBe('Há um tipo repetido. Deixe só um de cada.');
  });
});

describe('validarNovoItem', () => {
  it('aceita tipo em maiúsculas, números e _ com até 40 caracteres', () => {
    expect(validarNovoItem([], 'CNH_2026')).toBeNull();
    expect(validarNovoItem([], 'A'.repeat(40))).toBeNull();
  });

  it('recusa tipo vazio ou fora do padrão', () => {
    expect(validarNovoItem([], '')).toBe('Informe o tipo do documento.');
    expect(validarNovoItem([], 'cpf')).toBe(
      'Use só letras maiúsculas, números e _ (até 40).',
    );
    expect(validarNovoItem([], 'A'.repeat(41))).toBe(
      'Use só letras maiúsculas, números e _ (até 40).',
    );
  });

  it('recusa tipo já presente', () => {
    expect(validarNovoItem([{ tipo: 'CPF', obrigatorio: true }], 'CPF')).toBe(
      'Esse tipo já está na lista. Escolha outro.',
    );
  });

  it('recusa o 21º item', () => {
    expect(validarNovoItem(itens(20), 'EXTRA')).toBe(
      'Use no máximo 20 itens no modelo.',
    );
  });
});

describe('validarItens', () => {
  it('marca linha vazia e repetida na posição, sem diferenciar maiúsculas', () => {
    expect(
      validarItens([
        { tipo: 'CPF', obrigatorio: true },
        { tipo: '  ', obrigatorio: false },
        { tipo: 'cpf', obrigatorio: false },
      ]),
    ).toEqual([
      null,
      'Informe o tipo do documento.',
      'Esse tipo já está na lista. Escolha outro.',
    ]);
  });

  it('não marca lista correta', () => {
    expect(
      validarItens([
        { tipo: 'CPF', obrigatorio: true },
        { tipo: 'CTPS', obrigatorio: false },
      ]),
    ).toEqual([null, null]);
  });
});

describe('codificarTipo', () => {
  it('texto livre vira código do contrato (sem acento, espaços viram _)', () => {
    expect(codificarTipo('Comprovante de residência')).toBe(
      'COMPROVANTE_DE_RESIDENCIA',
    );
    expect(codificarTipo('  Foto 3x4 ')).toBe('FOTO_3X4');
    expect(codificarTipo('Acordo — salarial!!!')).toBe('ACORDO_SALARIAL');
    expect(codificarTipo('   ')).toBe('');
    expect(codificarTipo('a'.repeat(50))).toBe('A'.repeat(40));
  });
});
