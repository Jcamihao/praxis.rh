import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { RepositorioPgr } from '../aplicacao/repositorio-pgr';
import type { AssinaturaDto, SituacaoAssinatura } from '../dominio/assinatura';
import type { AtualizacaoPgr, ListaPgr, NovoPgr, PgrDto } from '../dominio/pgr';
import { paramsDe } from './parametros-http';

/** Adaptador HTTP do PGR. */
@Injectable()
export class RepositorioPgrHttp extends RepositorioPgr {
  private readonly http = inject(HttpClient);

  listar(empresaClienteId?: string): Promise<ListaPgr> {
    return firstValueFrom(
      this.http.get<ListaPgr>('/dp/pgr', {
        params: paramsDe({ empresaClienteId }),
      }),
    );
  }

  registrar(novo: NovoPgr): Promise<PgrDto> {
    return firstValueFrom(this.http.post<PgrDto>('/dp/pgr', novo));
  }

  atualizar(id: string, alteracao: AtualizacaoPgr): Promise<PgrDto> {
    return firstValueFrom(this.http.patch<PgrDto>(`/dp/pgr/${id}`, alteracao));
  }

  situacaoAssinatura(id: string): Promise<SituacaoAssinatura> {
    return firstValueFrom(
      this.http.get<SituacaoAssinatura>(`/dp/pgr/${id}/assinatura`),
    );
  }

  assinar(id: string, hashConteudo: string): Promise<AssinaturaDto> {
    return firstValueFrom(
      this.http.post<AssinaturaDto>(`/dp/pgr/${id}/assinar`, {
        hashConteudo,
      }),
    );
  }
}
