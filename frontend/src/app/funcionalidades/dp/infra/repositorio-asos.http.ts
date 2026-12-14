import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { RepositorioAsos } from '../aplicacao/repositorio-asos';
import type { AsoDto, FiltroAsos, ListaAsos, NovoAso } from '../dominio/aso';
import type { AssinaturaDto, SituacaoAssinatura } from '../dominio/assinatura';
import { paramsDe } from './parametros-http';

/** Adaptador HTTP dos ASOs. O anexo baixa como blob, sem interpretar o conteúdo. */
@Injectable()
export class RepositorioAsosHttp extends RepositorioAsos {
  private readonly http = inject(HttpClient);

  listar(filtro: FiltroAsos): Promise<ListaAsos> {
    return firstValueFrom(
      this.http.get<ListaAsos>('/dp/asos', {
        params: paramsDe({
          vinculoId: filtro.vinculoId,
          tipo: filtro.tipo,
          janela: filtro.janela,
        }),
      }),
    );
  }

  obter(id: string): Promise<AsoDto> {
    return firstValueFrom(this.http.get<AsoDto>(`/dp/asos/${id}`));
  }

  registrar(novo: NovoAso): Promise<AsoDto> {
    return firstValueFrom(this.http.post<AsoDto>('/dp/asos', novo));
  }

  anexar(id: string, conteudoBase64: string): Promise<{ arquivoId: string }> {
    return firstValueFrom(
      this.http.post<{ arquivoId: string }>(`/dp/asos/${id}/anexo`, {
        conteudoBase64,
      }),
    );
  }

  baixarAnexo(id: string): Promise<Blob> {
    return firstValueFrom(
      this.http.get(`/dp/asos/${id}/anexo`, { responseType: 'blob' }),
    );
  }

  situacaoAssinatura(id: string): Promise<SituacaoAssinatura> {
    return firstValueFrom(
      this.http.get<SituacaoAssinatura>(`/dp/asos/${id}/assinatura`),
    );
  }

  assinar(id: string, hashConteudo: string): Promise<AssinaturaDto> {
    return firstValueFrom(
      this.http.post<AssinaturaDto>(`/dp/asos/${id}/assinar`, {
        hashConteudo,
      }),
    );
  }
}
