import { inject, Injectable } from '@angular/core';
import type { ListaDocumentosVencendo } from '../dominio/documentos-vencendo';
import { RepositorioDocumentosVencendo } from './repositorio-documentos-vencendo';

@Injectable({ providedIn: 'root' })
export class ListarDocumentosVencendoUseCase {
  private readonly repositorio = inject(RepositorioDocumentosVencendo);

  executar(dias: number): Promise<ListaDocumentosVencendo> {
    return this.repositorio.listar(dias);
  }
}
