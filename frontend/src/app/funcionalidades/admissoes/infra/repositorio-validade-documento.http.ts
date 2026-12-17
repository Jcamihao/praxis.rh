import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { RepositorioValidadeDocumento } from '../aplicacao/repositorio-validade-documento';
import type { ReciboValidade } from '../dominio/validade-documento';

/** Adaptador HTTP da validade. Sem regra: monta URL e corpo. */
@Injectable()
export class RepositorioValidadeDocumentoHttp extends RepositorioValidadeDocumento {
  private readonly http = inject(HttpClient);

  definir(
    admissaoId: string,
    documentoId: string,
    validade: string | null,
  ): Promise<ReciboValidade> {
    return firstValueFrom(
      this.http.patch<ReciboValidade>(
        `/admissoes/${admissaoId}/documentos/${documentoId}/validade`,
        { validade },
      ),
    );
  }
}
