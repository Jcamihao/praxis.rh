import { inject, Injectable } from '@angular/core';
import type { Empresa } from '../dominio/empresa';
import { RepositorioEmpresas } from './repositorio-empresas';

@Injectable({ providedIn: 'root' })
export class ObterEmpresaUseCase {
  private readonly repositorio = inject(RepositorioEmpresas);

  executar(id: string): Promise<Empresa> {
    return this.repositorio.obter(id);
  }
}
