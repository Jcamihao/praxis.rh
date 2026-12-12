import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { RepositorioExportacaoFolha } from '../aplicacao/repositorio-exportacao-folha';
import type {
  ArquivosExportacao,
  CorpoExportacao,
} from '../dominio/exportacao';

/** Adaptador HTTP da exportação (CONTRATO-FOLHA 10-I). Sem regra: só URL e corpo. */
@Injectable()
export class RepositorioExportacaoFolhaHttp extends RepositorioExportacaoFolha {
  private readonly http = inject(HttpClient);

  exportar(corpo: CorpoExportacao): Promise<ArquivosExportacao> {
    return firstValueFrom(
      this.http.post<ArquivosExportacao>('/folha/exportacao', corpo),
    );
  }
}
