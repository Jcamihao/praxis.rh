// Estado do usuario: ativo=false com desativadoEm nulo e PENDENTE (convite ainda nao aceito).
// Regra pura, sem I/O.
export type EstadoUsuario = 'ATIVO' | 'PENDENTE' | 'DESATIVADO';

export function estadoDoUsuario(usuario: {
  ativo: boolean;
  desativadoEm: Date | null;
}): EstadoUsuario {
  if (usuario.ativo) return 'ATIVO';
  return usuario.desativadoEm === null ? 'PENDENTE' : 'DESATIVADO';
}
