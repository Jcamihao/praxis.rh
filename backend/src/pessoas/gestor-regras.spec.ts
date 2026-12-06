import {
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import {
  exigirGestorValido,
  MSG_GESTOR_CICLO,
  MSG_GESTOR_OUTRA_EMPRESA,
  MSG_GESTOR_PROPRIO,
} from './gestor-regras';

const vinculo = { id: 'v-1', empresaClienteId: 'emp-A' };

describe('exigirGestorValido', () => {
  it('gestor da mesma empresa, sem ciclo: passa', () => {
    expect(() =>
      exigirGestorValido(vinculo, 'v-2', {
        empresaClienteId: 'emp-A',
        gestorVinculoId: null,
      }),
    ).not.toThrow();
  });

  it('o proprio vinculo como gestor: 422', () => {
    expect(() =>
      exigirGestorValido(vinculo, 'v-1', {
        empresaClienteId: 'emp-A',
        gestorVinculoId: null,
      }),
    ).toThrow(new UnprocessableEntityException(MSG_GESTOR_PROPRIO));
  });

  it('gestor que nao existe no escritorio: 404 generico', () => {
    expect(() => exigirGestorValido(vinculo, 'v-2', null)).toThrow(
      NotFoundException,
    );
  });

  it('gestor de outra empresa-cliente: 422', () => {
    expect(() =>
      exigirGestorValido(vinculo, 'v-2', {
        empresaClienteId: 'emp-B',
        gestorVinculoId: null,
      }),
    ).toThrow(new UnprocessableEntityException(MSG_GESTOR_OUTRA_EMPRESA));
  });

  it('ciclo de dois niveis (B ja e gestor de A, e A quer B como gestor): 422', () => {
    expect(() =>
      exigirGestorValido(vinculo, 'v-2', {
        empresaClienteId: 'emp-A',
        gestorVinculoId: 'v-1',
      }),
    ).toThrow(new UnprocessableEntityException(MSG_GESTOR_CICLO));
  });
});
