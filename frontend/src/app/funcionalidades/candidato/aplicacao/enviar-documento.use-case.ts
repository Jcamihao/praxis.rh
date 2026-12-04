import { inject, Injectable } from '@angular/core';
import type { AdmissaoPublica } from '../dominio/admissao-publica';
import { RepositorioCandidato } from './repositorio-candidato';

@Injectable({ providedIn: 'root' })
export class EnviarDocumentoUseCase {
  private readonly repositorio = inject(RepositorioCandidato);

  executar(tipo: string, arquivo: File): Promise<AdmissaoPublica> {
    return this.repositorio.enviarDocumento(tipo, arquivo);
  }
}
