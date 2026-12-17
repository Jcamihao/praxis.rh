import type { ReciboValidade } from '../dominio/validade-documento';

/** Porta da validade de documento aprovado (PATCH /admissoes/:id/documentos/:docId/validade). */
export abstract class RepositorioValidadeDocumento {
  abstract definir(
    admissaoId: string,
    documentoId: string,
    validade: string | null,
  ): Promise<ReciboValidade>;
}
