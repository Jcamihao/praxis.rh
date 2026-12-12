import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { RepositorioCustosFolha } from '../aplicacao/repositorio-custos-folha';
import type { CustosEmpresa } from '../dominio/custos';

/** Adaptador HTTP dos custos (CONTRATO-FOLHA 10-F). Sem regra: só URL e query. */
@Injectable()
export class RepositorioCustosFolhaHttp extends RepositorioCustosFolha {
  private readonly http = inject(HttpClient);

  custos(empresaClienteId: string, ano: number): Promise<CustosEmpresa> {
    return firstValueFrom(
      this.http.get<CustosEmpresa>(
        `/folha/empresas/${empresaClienteId}/custos`,
        {
          params: { ano: String(ano) },
        },
      ),
    );
  }
}
