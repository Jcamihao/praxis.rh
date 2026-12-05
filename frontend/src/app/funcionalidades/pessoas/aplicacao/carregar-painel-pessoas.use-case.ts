import { inject, Injectable } from '@angular/core';
import type { FiltroPainel, PainelPessoas } from '../dominio/painel';
import { RepositorioPainelPessoas } from './repositorio-painel-pessoas';

@Injectable({ providedIn: 'root' })
export class CarregarPainelPessoasUseCase {
  private readonly repositorio = inject(RepositorioPainelPessoas);

  executar(filtro: FiltroPainel): Promise<PainelPessoas> {
    return this.repositorio.painel(filtro);
  }
}
