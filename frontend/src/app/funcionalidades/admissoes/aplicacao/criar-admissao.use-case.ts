import { inject, Injectable } from '@angular/core';
import type { AdmissaoCriada, NovaAdmissao } from '../dominio/admissao-painel';
import { RepositorioAdmissoes } from './repositorio-admissoes';

/** Cria a admissão e devolve o token cru, que só existe nesta resposta. */
@Injectable({ providedIn: 'root' })
export class CriarAdmissaoUseCase {
  private readonly repositorio = inject(RepositorioAdmissoes);

  executar(dados: NovaAdmissao): Promise<AdmissaoCriada> {
    return this.repositorio.criar(dados);
  }
}
