import { inject, Injectable } from '@angular/core';
import type { ItemModelo } from '../dominio/modelo-documentos';
import { RepositorioEmpresas } from './repositorio-empresas';

@Injectable({ providedIn: 'root' })
export class LerModeloUseCase {
  private readonly repositorio = inject(RepositorioEmpresas);

  executar(empresaId: string): Promise<ItemModelo[]> {
    return this.repositorio.modelo(empresaId);
  }
}
