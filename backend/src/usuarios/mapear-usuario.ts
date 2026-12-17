import type { Papel } from '@prisma/client';
import type { Modulo } from '../modulos/modulos.service';
import { estadoDoUsuario, type EstadoUsuario } from './estado-usuario';

export type LinhaUsuario = {
  id: string;
  nome: string;
  email: string;
  papel: Papel;
  ativo: boolean;
  desativadoEm: Date | null;
  criadoEm: Date;
};
export const SELECAO_USUARIO = {
  id: true,
  nome: true,
  email: true,
  papel: true,
  ativo: true,
  desativadoEm: true,
  criadoEm: true,
} as const;

export type UsuarioResposta = {
  id: string;
  nome: string;
  email: string;
  papel: Papel;
  estado: EstadoUsuario;
  criadoEm: Date;
  conviteExpiraEm: Date | null;
  // null = sem restricao (todos os contratados). ADMIN e sempre null.
  modulos: Modulo[] | null;
};

// Resposta publica do usuario: nunca traz senhaHash nem hash de convite.
export function paraResposta(
  linha: LinhaUsuario,
  convite: { expiraEm: Date } | undefined,
  restritos: readonly Modulo[] = [],
): UsuarioResposta {
  const estado = estadoDoUsuario(linha);
  return {
    id: linha.id,
    nome: linha.nome,
    email: linha.email,
    papel: linha.papel,
    estado,
    criadoEm: linha.criadoEm,
    conviteExpiraEm: estado === 'PENDENTE' ? (convite?.expiraEm ?? null) : null,
    modulos:
      linha.papel === 'ADMIN' || restritos.length === 0 ? null : [...restritos],
  };
}
