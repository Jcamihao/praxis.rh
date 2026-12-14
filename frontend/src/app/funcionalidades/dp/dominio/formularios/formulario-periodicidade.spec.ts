import { describe, expect, it } from 'vitest';
import {
  validarOverridePeriodicidade,
  type FormularioOverridePeriodicidade,
} from './formulario-periodicidade';

const VALIDO: FormularioOverridePeriodicidade = {
  empresaClienteId: 'e1',
  codigo: 'PERIODICO_EXPOSTO',
  vigenteDesde: '01/01/2027',
};

describe('validarOverridePeriodicidade', () => {
  it('aceita alteração completa', () => {
    expect(validarOverridePeriodicidade(VALIDO)).toEqual({});
  });

  it('pede empresa e regra; data precisa ser real', () => {
    expect(
      validarOverridePeriodicidade({
        ...VALIDO,
        empresaClienteId: '',
        codigo: '',
      }),
    ).toEqual({
      empresaClienteId: 'Escolha a empresa.',
      codigo: 'Escolha a regra.',
    });
    expect(
      validarOverridePeriodicidade({ ...VALIDO, vigenteDesde: '29/02/2027' }),
    ).toEqual({ vigenteDesde: 'Data inválida. Use dd/mm/aaaa.' });
  });
});
