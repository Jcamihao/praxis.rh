import type { RespostaReflexo } from '../dominio/reflexo';

/** Porta da estimativa de reflexo na folha. Só leitura. */
export abstract class RepositorioReflexo {
  abstract estimar(pedidoId: string): Promise<RespostaReflexo>;
}
