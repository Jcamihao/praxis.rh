import { inject, Injectable } from '@angular/core';
import type { LinkGerado } from './repositorio-admissoes';
import { RepositorioAdmissoes } from './repositorio-admissoes';

/** Revoga os links ativos e gera um novo; o token só existe nesta resposta. */
@Injectable({ providedIn: 'root' })
export class GerarNovoLinkUseCase {
  private readonly repositorio = inject(RepositorioAdmissoes);

  executar(id: string): Promise<LinkGerado> {
    return this.repositorio.gerarNovoLink(id);
  }
}
