import type { ListaAtivosSemAso } from '../dominio/ativos-sem-aso';

/** Porta do retrato de saúde do DP (rota /dp/saude/ativos-sem-aso). */
export abstract class RepositorioSaudeDp {
  abstract ativosSemAso(): Promise<ListaAtivosSemAso>;
}
