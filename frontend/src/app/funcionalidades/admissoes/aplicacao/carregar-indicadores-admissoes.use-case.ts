import { inject, Injectable } from '@angular/core';
import type { IndicadoresAdmissao } from '../dominio/indicadores-admissao';
import { RepositorioAdmissoes } from './repositorio-admissoes';

/** Indicadores do painel vêm do escritório inteiro, não da página da lista. */
@Injectable({ providedIn: 'root' })
export class CarregarIndicadoresAdmissoesUseCase {
  private readonly repositorio = inject(RepositorioAdmissoes);

  executar(): Promise<IndicadoresAdmissao> {
    return this.repositorio.indicadores();
  }
}
