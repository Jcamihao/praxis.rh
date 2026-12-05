import { inject, Injectable } from '@angular/core';
import type { Inicio } from '../dominio/inicio';
import { RepositorioInicio } from './repositorio-inicio';

@Injectable({ providedIn: 'root' })
export class CarregarInicioUseCase {
  private readonly repositorio = inject(RepositorioInicio);

  executar(): Promise<Inicio> {
    return this.repositorio.obter();
  }
}
