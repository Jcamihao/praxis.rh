import type { EstadoUsuario } from '../dominio/usuario';
import type { TomPilulaDp } from '../../../compartilhado/pilula-status/pilula-status';

const TONS_ESTADO: Record<EstadoUsuario, TomPilulaDp> = {
  ATIVO: 'oliva',
  PENDENTE: 'amarelo',
  DESATIVADO: 'cinza',
};

export function tomDoEstado(estado: EstadoUsuario): TomPilulaDp {
  return TONS_ESTADO[estado];
}

const formatadorExpiracao = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Sao_Paulo',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});

export function formatarExpiracao(iso: string | null): string {
  return iso ? formatadorExpiracao.format(new Date(iso)) : '';
}
