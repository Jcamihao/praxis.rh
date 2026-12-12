import { inject, Injectable } from '@angular/core';
import type { CustosEmpresa } from '../dominio/custos';
import { RepositorioCustosFolha } from './repositorio-custos-folha';

@Injectable({ providedIn: 'root' })
export class ObterCustosUseCase {
  private readonly repositorio = inject(RepositorioCustosFolha);

  executar(empresaClienteId: string, ano: number): Promise<CustosEmpresa> {
    return this.repositorio.custos(empresaClienteId, ano);
  }
}
