import type {
  Conferencia,
  IndicadorMes,
  SerieIndicadores,
} from '../dominio/conferencia';

/** Porta da conferência antes do fechamento (rotas /dp/conferencia). */
export abstract class RepositorioConferencia {
  abstract obterConferencia(
    empresaClienteId: string,
    competencia: string,
  ): Promise<Conferencia>;
  abstract registrar(
    empresaClienteId: string,
    competencia: string,
  ): Promise<IndicadorMes>;
  abstract listarIndicadores(
    empresaClienteId: string,
    meses?: number,
  ): Promise<SerieIndicadores>;
}
