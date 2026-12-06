import { inject, Injectable } from '@angular/core';
import type { AdmissaoPublica } from '../dominio/admissao-publica';
import { RepositorioCandidato } from './repositorio-candidato';

@Injectable({ providedIn: 'root' })
export class AbrirAdmissaoUseCase {
  private readonly repositorio = inject(RepositorioCandidato);

  executar(): Promise<AdmissaoPublica> {
    return this.repositorio.abrir();
  }
}
