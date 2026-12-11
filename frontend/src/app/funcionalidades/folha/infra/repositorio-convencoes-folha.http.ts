import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { RepositorioConvencoesFolha } from '../aplicacao/repositorio-convencoes-folha';
import type {
  ConvencaoFolha,
  CorpoConvencao,
} from '../dominio/convencao-folha';

/** Adaptador HTTP das convenções (CONTRATO-FOLHA §5 e §6). Sem regra: só URL e corpo. */
@Injectable()
export class RepositorioConvencoesFolhaHttp extends RepositorioConvencoesFolha {
  private readonly http = inject(HttpClient);

  listar(empresaClienteId: string): Promise<ConvencaoFolha[]> {
    return firstValueFrom(
      this.http.get<ConvencaoFolha[]>('/folha/convencoes', {
        params: { empresaClienteId },
      }),
    );
  }

  criar(
    empresaClienteId: string,
    corpo: CorpoConvencao,
  ): Promise<ConvencaoFolha> {
    return firstValueFrom(
      this.http.post<ConvencaoFolha>('/folha/convencoes', {
        ...corpo,
        empresaClienteId,
      }),
    );
  }

  atualizar(id: string, corpo: CorpoConvencao): Promise<ConvencaoFolha> {
    return firstValueFrom(
      this.http.put<ConvencaoFolha>(`/folha/convencoes/${id}`, corpo),
    );
  }
}
