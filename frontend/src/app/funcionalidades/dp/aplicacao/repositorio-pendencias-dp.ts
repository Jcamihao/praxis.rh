import type {
  EstadoPendencia,
  PendenciaDto,
  ReciboAceitePendencia,
  ReciboDispensaPendencia,
} from '../dominio/pendencia';

/** Porta das pendências sugeridas do DP (rotas /lembretes/sugeridos). */
export abstract class RepositorioPendenciasDp {
  abstract listar(estado: EstadoPendencia): Promise<PendenciaDto[]>;
  abstract aceitar(id: string): Promise<ReciboAceitePendencia>;
  abstract dispensar(id: string): Promise<ReciboDispensaPendencia>;
}
