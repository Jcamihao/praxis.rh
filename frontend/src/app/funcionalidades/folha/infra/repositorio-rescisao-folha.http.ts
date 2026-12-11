import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { RepositorioRescisaoFolha } from '../aplicacao/repositorio-rescisao-folha';
import type {
  CorpoRescisao,
  ReciboRescisao,
  ResultadoRescisao,
} from '../dominio/rescisao';

/** Adaptador HTTP da rescisão (CONTRATO-FOLHA 10-F). Sem regra: só URL e corpo. */
@Injectable()
export class RepositorioRescisaoFolhaHttp extends RepositorioRescisaoFolha {
  private readonly http = inject(HttpClient);

  simular(corpo: CorpoRescisao): Promise<ResultadoRescisao> {
    return firstValueFrom(
      this.http.post<ResultadoRescisao>('/folha/rescisoes/simular', corpo),
    );
  }

  gravar(corpo: CorpoRescisao): Promise<ReciboRescisao> {
    return firstValueFrom(
      this.http.post<ReciboRescisao>('/folha/rescisoes', corpo),
    );
  }
}
