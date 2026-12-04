import { inject, Injectable } from '@angular/core';
import type { AdmissaoDetalhe } from '../dominio/admissao-detalhe';
import { RepositorioAdmissoes } from './repositorio-admissoes';

@Injectable({ providedIn: 'root' })
export class AprovarDocumentoUseCase {
  private readonly repositorio = inject(RepositorioAdmissoes);

  executar(id: string, documentoId: string): Promise<AdmissaoDetalhe> {
    return this.repositorio.aprovarDocumento(id, documentoId);
  }
}
