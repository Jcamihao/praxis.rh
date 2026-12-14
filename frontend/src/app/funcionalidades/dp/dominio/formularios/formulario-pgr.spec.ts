import { describe, expect, it } from 'vitest';
import {
  LIMITE_AGENTES_PGR,
  validarPgr,
  type FormularioPgr,
} from './formulario-pgr';

const VALIDO: FormularioPgr = {
  empresaClienteId: 'e1',
  cargo: '',
  risco: 'GRAU_3',
  agentes: 'Calor do forno e ruído das batedeiras.',
};

describe('validarPgr', () => {
  it('aceita PGR para todos os cargos (cargo vazio)', () => {
    expect(validarPgr(VALIDO)).toEqual({});
  });

  it('pede empresa, grau e agentes', () => {
    expect(
      validarPgr({ ...VALIDO, empresaClienteId: '', risco: '', agentes: '' }),
    ).toEqual({
      empresaClienteId: 'Escolha a empresa.',
      risco: 'Escolha o grau de risco.',
      agentes: 'Informe os agentes.',
    });
  });

  it('agentes clínicos e acima de 300', () => {
    expect(
      validarPgr({ ...VALIDO, agentes: 'depressão no turno' }).agentes,
    ).toBe('Agentes com conteúdo clínico.');
    expect(
      validarPgr({ ...VALIDO, agentes: 'x'.repeat(LIMITE_AGENTES_PGR + 1) })
        .agentes,
    ).toBe('Use até 300 caracteres.');
  });
});
