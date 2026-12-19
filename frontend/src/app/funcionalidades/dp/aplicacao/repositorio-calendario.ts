import type {
  EstadoObrigacao,
  LinhaCalendario,
  PainelCalendario,
} from '../dominio/calendario';

/** Porta do calendário de obrigações (rotas /dp/calendario). */
export abstract class RepositorioCalendario {
  abstract obterPainel(
    empresaClienteId: string,
    competencia: string,
  ): Promise<PainelCalendario>;
  abstract definirEstado(
    empresaClienteId: string,
    competencia: string,
    codigo: string,
    estado: EstadoObrigacao,
  ): Promise<LinhaCalendario>;
  abstract definirResponsavel(
    empresaClienteId: string,
    competencia: string,
    codigo: string,
    responsavelId: string | null,
  ): Promise<LinhaCalendario>;
}
