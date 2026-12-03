import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import type { Pagina } from '../../../compartilhado/pagina';
import type { EmpresaResumo } from '../aplicacao/repositorio-empresas';
import { RepositorioEmpresas } from '../aplicacao/repositorio-empresas';

@Injectable()
export class RepositorioEmpresasHttp extends RepositorioEmpresas {
  private readonly http = inject(HttpClient);

  listar(pagina: number, limite: number): Promise<Pagina<EmpresaResumo>> {
    return firstValueFrom(
      this.http.get<Pagina<EmpresaResumo>>('/empresas', {
        params: { pagina: String(pagina), limite: String(limite) },
      }),
    );
  }
}
