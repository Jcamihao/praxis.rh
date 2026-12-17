import { inject, Injectable } from '@angular/core';
import type { ReciboValidade } from '../dominio/validade-documento';
import { RepositorioValidadeDocumento } from './repositorio-validade-documento';

@Injectable({ providedIn: 'root' })
export class DefinirValidadeDocumentoUseCase {
  private readonly repositorio = inject(RepositorioValidadeDocumento);

  executar(
    admissaoId: string,
    documentoId: string,
    validade: string | null,
  ): Promise<ReciboValidade> {
    return this.repositorio.definir(admissaoId, documentoId, validade);
  }
}
