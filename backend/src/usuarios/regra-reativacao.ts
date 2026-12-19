import { estadoDoUsuario } from './estado-usuario';

// So usuario DESATIVADO pode ser reativado. ATIVO e PENDENTE nao passam. Regra pura, sem I/O.
export function alvoReativavel(alvo: {
  ativo: boolean;
  desativadoEm: Date | null;
}): boolean {
  return estadoDoUsuario(alvo) === 'DESATIVADO';
}
