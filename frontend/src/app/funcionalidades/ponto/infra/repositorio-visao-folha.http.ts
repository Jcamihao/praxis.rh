import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { RepositorioVisaoFolha } from '../aplicacao/repositorio-visao-folha';
import type { VisaoFolhaPonto } from '../dominio/folha-ponto';

/** Adaptador HTTP de GET /ponto/:vinculoId/visao-folha. A rota recebe ano e mes em separado. */
@Injectable()
export class RepositorioVisaoFolhaHttp extends RepositorioVisaoFolha {
  private readonly http = inject(HttpClient);

  visao(vinculoId: string, ano: number, mes: number): Promise<VisaoFolhaPonto> {
    const params = new HttpParams().set('ano', ano).set('mes', mes);
    return firstValueFrom(
      this.http.get<VisaoFolhaPonto>(`/ponto/${vinculoId}/visao-folha`, {
        params,
      }),
    );
  }
}
