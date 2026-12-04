import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import type { Pagina } from '../../../compartilhado/pagina';
import type { Empresa, NovaEmpresa } from '../dominio/empresa';
import type { ItemModelo } from '../dominio/modelo-documentos';
import { RepositorioEmpresas } from '../aplicacao/repositorio-empresas';

@Injectable()
export class RepositorioEmpresasHttp extends RepositorioEmpresas {
  private readonly http = inject(HttpClient);

  listar(pagina: number, limite: number): Promise<Pagina<Empresa>> {
    return firstValueFrom(
      this.http.get<Pagina<Empresa>>('/empresas', {
        params: { pagina: String(pagina), limite: String(limite) },
      }),
    );
  }

  obter(id: string): Promise<Empresa> {
    return firstValueFrom(this.http.get<Empresa>(`/empresas/${id}`));
  }

  criar(dados: NovaEmpresa): Promise<Empresa> {
    return firstValueFrom(this.http.post<Empresa>('/empresas', dados));
  }

  modelo(id: string): Promise<ItemModelo[]> {
    return firstValueFrom(
      this.http.get<ItemModelo[]>(`/empresas/${id}/modelo`),
    );
  }

  salvarModelo(id: string, itens: ItemModelo[]): Promise<ItemModelo[]> {
    return firstValueFrom(
      this.http.put<ItemModelo[]>(`/empresas/${id}/modelo`, { itens }),
    );
  }
}
