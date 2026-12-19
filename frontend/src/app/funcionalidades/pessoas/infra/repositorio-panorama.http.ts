import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import {
  RepositorioPanorama,
  type DetalheComPanorama,
} from '../aplicacao/repositorio-panorama';

/** Adaptador HTTP do panorama da pessoa. Sem regra. */
@Injectable()
export class RepositorioPanoramaHttp extends RepositorioPanorama {
  private readonly http = inject(HttpClient);

  obter(pessoaId: string): Promise<DetalheComPanorama> {
    return firstValueFrom(
      this.http.get<DetalheComPanorama>(`/pessoas/${pessoaId}/panorama`),
    );
  }
}
