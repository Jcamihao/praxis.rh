import type {
  NovoOverridePeriodicidade,
  OverridePeriodicidade,
  PeriodicidadeAplicavel,
} from '../dominio/periodicidade';

/** Porta da periodicidade NR-7 (rotas /dp/periodicidade). Alterar é só administrador. */
export abstract class RepositorioPeriodicidade {
  abstract aplicavel(empresaClienteId: string): Promise<PeriodicidadeAplicavel>;
  abstract listarOverrides(
    empresaClienteId?: string,
  ): Promise<OverridePeriodicidade[]>;
  abstract registrarOverride(
    novo: NovoOverridePeriodicidade,
  ): Promise<OverridePeriodicidade>;
}
