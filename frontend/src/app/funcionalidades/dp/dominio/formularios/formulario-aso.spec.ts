import { describe, expect, it } from 'vitest';
import {
  LIMITE_EMISSOR_ASO,
  LIMITE_OBSERVACAO_ASO,
  validarAso,
  type FormularioAso,
} from './formulario-aso';

const VALIDO: FormularioAso = {
  vinculoId: 'v1',
  tipo: 'PERIODICO',
  realizadaEm: '16/12/2025',
  resultado: 'APTO',
  emissor: 'Dra. Paula Menezes · CRM-SP 123456',
  observacao: '',
};

describe('validarAso', () => {
  it('aceita ASO completo', () => {
    expect(validarAso(VALIDO)).toEqual({});
  });

  it('pede pessoa, tipo, data e resultado', () => {
    expect(
      validarAso({
        ...VALIDO,
        vinculoId: '',
        tipo: '',
        realizadaEm: '',
        resultado: '',
      }),
    ).toEqual({
      vinculoId: 'Escolha a pessoa.',
      tipo: 'Escolha o tipo.',
      realizadaEm: 'Data inválida. Use dd/mm/aaaa.',
      resultado: 'Escolha o resultado.',
    });
  });

  it('emissor é obrigatório e tem até 120 caracteres', () => {
    expect(validarAso({ ...VALIDO, emissor: '   ' }).emissor).toBe(
      'Informe o emissor.',
    );
    expect(
      validarAso({ ...VALIDO, emissor: 'x'.repeat(LIMITE_EMISSOR_ASO + 1) })
        .emissor,
    ).toBe('Use até 120 caracteres.');
  });

  it('observação clínica e limite de 300', () => {
    expect(
      validarAso({ ...VALIDO, observacao: 'diagnóstico' }).observacao,
    ).toBe('Observação com conteúdo clínico.');
    expect(
      validarAso({
        ...VALIDO,
        observacao: 'x'.repeat(LIMITE_OBSERVACAO_ASO + 1),
      }).observacao,
    ).toBe('Use até 300 caracteres.');
  });
});
