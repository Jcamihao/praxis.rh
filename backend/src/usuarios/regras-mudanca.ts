import type { Papel } from '@prisma/client';

export type AlvoMudanca = {
  id: string;
  papel: Papel;
  ativo: boolean;
  desativadoEm: Date | null;
};
export type PedidoMudanca = { papel?: Papel; ativo?: false };

export type Mudanca =
  | { tipo: 'SEM_ALTERACAO' }
  | { tipo: 'NEGADA' }
  | { tipo: 'ULTIMO_ADMIN' }
  | {
      tipo: 'APLICAR';
      trocaPapel: boolean;
      novoPapel: Papel;
      desativa: boolean;
    };

// Regra pura das mudancas de papel e de desativacao. `outrosAdminsAtivos` = ADMIN ativos do
// escritorio sem o alvo (PENDENTE e DESATIVADO nao contam). Quem chama conta sob a trava.
export function regrasDaMudanca(
  atorId: string,
  alvo: AlvoMudanca,
  pedido: PedidoMudanca,
  outrosAdminsAtivos: number,
): Mudanca {
  const ehProprio = alvo.id === atorId;
  const trocaPapel = pedido.papel !== undefined && pedido.papel !== alvo.papel;
  const desativa = pedido.ativo === false && alvo.desativadoEm === null;

  if (ehProprio && (trocaPapel || pedido.ativo === false)) {
    return { tipo: 'NEGADA' };
  }
  if (!trocaPapel && !desativa) return { tipo: 'SEM_ALTERACAO' };

  const novoPapel = pedido.papel ?? alvo.papel;
  const deixaDeSerAdminAtivo =
    alvo.papel === 'ADMIN' && alvo.ativo && (novoPapel !== 'ADMIN' || desativa);
  if (deixaDeSerAdminAtivo && outrosAdminsAtivos < 1) {
    return { tipo: 'ULTIMO_ADMIN' };
  }
  return { tipo: 'APLICAR', trocaPapel, novoPapel, desativa };
}
