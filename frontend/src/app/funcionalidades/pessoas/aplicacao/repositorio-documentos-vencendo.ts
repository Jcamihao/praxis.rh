import type { ListaDocumentosVencendo } from '../dominio/documentos-vencendo';

/** Porta da lista de documentos que vencem (GET /pessoas/vencendo). */
export abstract class RepositorioDocumentosVencendo {
  abstract listar(dias: number): Promise<ListaDocumentosVencendo>;
}
