import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { RepositorioDocumentosVencendo } from '../aplicacao/repositorio-documentos-vencendo';
import type { ListaDocumentosVencendo } from '../dominio/documentos-vencendo';

/** Adaptador HTTP de GET /pessoas/vencendo. Sem regra. */
@Injectable()
export class RepositorioDocumentosVencendoHttp extends RepositorioDocumentosVencendo {
  private readonly http = inject(HttpClient);

  listar(dias: number): Promise<ListaDocumentosVencendo> {
    return firstValueFrom(
      this.http.get<ListaDocumentosVencendo>('/pessoas/vencendo', {
        params: { dias: String(dias) },
      }),
    );
  }
}
