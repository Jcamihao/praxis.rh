import { inject, Injectable } from '@angular/core';
import type { Pagina } from '../../../compartilhado/pagina';
import type { Empresa } from '../dominio/empresa';
import { RepositorioEmpresas } from './repositorio-empresas';

@Injectable({ providedIn: 'root' })
export class ListarEmpresasUseCase {
  private readonly repositorio = inject(RepositorioEmpresas);

  executar(pagina: number, limite: number): Promise<Pagina<Empresa>> {
    return this.repositorio.listar(pagina, limite);
  }
}
