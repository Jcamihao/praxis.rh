import {
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';

// Gestor e outro vinculo do mesmo escritorio e da mesma empresa-cliente. Sem ciclo de dois niveis:
// A gestor de B e B gestor de A e 422. Mensagens fixas: nunca ecoam id nem nome.
export const MSG_GESTOR_PROPRIO = 'vinculo nao pode ser gestor de si mesmo';
export const MSG_GESTOR_OUTRA_EMPRESA = 'gestor precisa ser da mesma empresa';
export const MSG_GESTOR_CICLO = 'gestor ja e subordinado deste vinculo';

export type VinculoDeGestao = { id: string; empresaClienteId: string };
export type GestorAchado = {
  empresaClienteId: string;
  gestorVinculoId: string | null;
};

// gestor = null quando o id nao existe neste escritorio (404 generico, igual aos demais vinculos).
export function exigirGestorValido(
  vinculo: VinculoDeGestao,
  gestorId: string,
  gestor: GestorAchado | null,
): void {
  if (gestorId === vinculo.id) {
    throw new UnprocessableEntityException(MSG_GESTOR_PROPRIO);
  }
  if (gestor === null) throw new NotFoundException('nao encontrado');
  if (gestor.empresaClienteId !== vinculo.empresaClienteId) {
    throw new UnprocessableEntityException(MSG_GESTOR_OUTRA_EMPRESA);
  }
  if (gestor.gestorVinculoId === vinculo.id) {
    throw new UnprocessableEntityException(MSG_GESTOR_CICLO);
  }
}
