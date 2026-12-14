import { inject, Injectable } from '@angular/core';
import type { ListaAtivosSemAso } from '../dominio/ativos-sem-aso';
import { RepositorioSaudeDp } from './repositorio-saude-dp';

@Injectable({ providedIn: 'root' })
export class ListarAtivosSemAsoUseCase {
  private readonly repositorio = inject(RepositorioSaudeDp);

  executar(): Promise<ListaAtivosSemAso> {
    return this.repositorio.ativosSemAso();
  }
}
