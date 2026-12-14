import { describe, expect, it } from 'vitest';
import {
  LIMITE_NATUREZA_CAT,
  validarCat,
  type FormularioCat,
} from './formulario-cat';

const VALIDO: FormularioCat = {
  vinculoId: 'v1',
  dataHora: '01/12/2026 09:15',
  tipo: 'TRABALHO',
  natureza: 'Corte na mão esquerda',
};

describe('validarCat', () => {
  it('aceita CAT completa', () => {
    expect(validarCat(VALIDO)).toEqual({});
  });

  it('data e hora precisam ser reais no formato dd/mm/aaaa hh:mm', () => {
    expect(validarCat({ ...VALIDO, dataHora: '01/12/2026' }).dataHora).toBe(
      'Data e hora inválidas. Use dd/mm/aaaa hh:mm.',
    );
    expect(
      validarCat({ ...VALIDO, dataHora: '01/12/2026 25:00' }).dataHora,
    ).toBe('Data e hora inválidas. Use dd/mm/aaaa hh:mm.');
  });

  it('natureza vazia, clínica e acima do limite', () => {
    expect(validarCat({ ...VALIDO, natureza: ' ' }).natureza).toBe(
      'Informe a natureza.',
    );
    expect(
      validarCat({ ...VALIDO, natureza: 'fratura no punho' }).natureza,
    ).toBe('Natureza com conteúdo clínico.');
    expect(
      validarCat({ ...VALIDO, natureza: 'x'.repeat(LIMITE_NATUREZA_CAT + 1) })
        .natureza,
    ).toBe('Use até 120 caracteres.');
  });

  it('pede pessoa e tipo', () => {
    expect(validarCat({ ...VALIDO, vinculoId: '', tipo: '' })).toEqual({
      vinculoId: 'Escolha a pessoa.',
      tipo: 'Escolha o tipo.',
    });
  });
});
