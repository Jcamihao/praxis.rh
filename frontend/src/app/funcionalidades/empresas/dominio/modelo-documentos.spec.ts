import { describe, expect, it } from 'vitest';
import {
  LIMITE_ITENS_MODELO,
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
    expect(validarModelo(itens(21))).toBe(
      'O modelo aceita no máximo 20 itens.',
    );
  });

  it('recusa lista vazia', () => {
    expect(validarModelo([])).toBe(
      'O modelo precisa de pelo menos um documento.',
    );
  });

  it('recusa tipo repetido e nomeia o tipo', () => {
    expect(
      validarModelo([
        { tipo: 'CPF', obrigatorio: true },
        { tipo: 'CPF', obrigatorio: false },
      ]),
    ).toBe('O tipo CPF aparece mais de uma vez.');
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
      'O tipo CPF já está na lista.',
    );
  });

  it('recusa o 21º item', () => {
    expect(validarNovoItem(itens(20), 'EXTRA')).toBe(
      'O modelo aceita no máximo 20 itens.',
    );
  });
});
