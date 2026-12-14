import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { RepositorioCats } from '../aplicacao/repositorio-cats';
import type {
  CatDto,
  EstadoCatFiltro,
  ListaCats,
  NovaCat,
} from '../dominio/cat';
import { paramsDe } from './parametros-http';

/** Adaptador HTTP das CATs. */
@Injectable()
export class RepositorioCatsHttp extends RepositorioCats {
  private readonly http = inject(HttpClient);

  listar(estado?: EstadoCatFiltro): Promise<ListaCats> {
    return firstValueFrom(
      this.http.get<ListaCats>('/dp/cats', { params: paramsDe({ estado }) }),
    );
  }

  registrar(nova: NovaCat): Promise<CatDto> {
    return firstValueFrom(this.http.post<CatDto>('/dp/cats', nova));
  }

  enviar(id: string): Promise<CatDto> {
    return firstValueFrom(
      this.http.post<CatDto>(`/dp/cats/${id}/enviar`, null),
    );
  }
}
