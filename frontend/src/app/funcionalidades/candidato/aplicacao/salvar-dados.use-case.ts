import { inject, Injectable } from '@angular/core';
import {
  type AdmissaoPublica,
  type DadosPessoais,
} from '../dominio/admissao-publica';
import { somenteDigitos } from '../dominio/cpf';
import { RepositorioCandidato } from './repositorio-candidato';

@Injectable({ providedIn: 'root' })
export class SalvarDadosUseCase {
  private readonly repositorio = inject(RepositorioCandidato);

  executar(dados: DadosPessoais): Promise<AdmissaoPublica> {
    return this.repositorio.salvarDados({
      ...dados,
      cpf: somenteDigitos(dados.cpf),
      rg: dados.rg.trim(),
      endereco: dados.endereco.trim(),
    });
  }
}
