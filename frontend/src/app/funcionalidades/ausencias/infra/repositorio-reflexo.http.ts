import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { RepositorioReflexo } from '../aplicacao/repositorio-reflexo';
import type { RespostaReflexo } from '../dominio/reflexo';

/** Adaptador HTTP de POST /ausencias/pedidos/:id/estimativa-reflexo (sem corpo). */
@Injectable()
export class RepositorioReflexoHttp extends RepositorioReflexo {
  private readonly http = inject(HttpClient);

  estimar(pedidoId: string): Promise<RespostaReflexo> {
    return firstValueFrom(
      this.http.post<RespostaReflexo>(
        `/ausencias/pedidos/${pedidoId}/estimativa-reflexo`,
        null,
      ),
    );
  }
}
