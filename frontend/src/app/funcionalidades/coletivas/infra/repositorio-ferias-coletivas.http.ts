import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { RepositorioFeriasColetivas } from '../aplicacao/repositorio-ferias-coletivas';
import type {
  CancelamentoFeriasColetivas,
  DestinatarioAviso,
  FeriasColetivaDto,
  NovaColetiva,
  PreviaFeriasColetivas,
  ReciboAplicacao,
} from '../dominio/ferias-coletivas';

/** Adaptador HTTP do CONTRATO-FERIAS-COLETIVAS. O interceptorApi cuida do prefixo /api. */
@Injectable()
export class RepositorioFeriasColetivasHttp extends RepositorioFeriasColetivas {
  private readonly http = inject(HttpClient);

  async listar(
    empresaClienteId: string,
    ano: string,
  ): Promise<FeriasColetivaDto[]> {
    const params = new HttpParams()
      .set('empresaClienteId', empresaClienteId)
      .set('ano', ano);
    const resposta = await firstValueFrom(
      this.http.get<{ itens: FeriasColetivaDto[] }>('/ferias-coletivas', {
        params,
      }),
    );
    return resposta.itens;
  }

  obter(id: string): Promise<PreviaFeriasColetivas> {
    return firstValueFrom(
      this.http.get<PreviaFeriasColetivas>(`/ferias-coletivas/${id}`),
    );
  }

  criar(nova: NovaColetiva): Promise<FeriasColetivaDto> {
    return firstValueFrom(
      this.http.post<FeriasColetivaDto>('/ferias-coletivas', nova),
    );
  }

  registrarAviso(
    id: string,
    destinatario: DestinatarioAviso,
    em: string,
  ): Promise<FeriasColetivaDto> {
    return firstValueFrom(
      this.http.post<FeriasColetivaDto>(`/ferias-coletivas/${id}/avisos`, {
        destinatario,
        em,
      }),
    );
  }

  /** Idempotente no backend: aplicar de novo devolve o mesmo recibo. Ainda assim a tela não repete sozinha. */
  aplicar(id: string): Promise<ReciboAplicacao> {
    return firstValueFrom(
      this.http.post<ReciboAplicacao>(`/ferias-coletivas/${id}/aplicar`, null),
    );
  }

  cancelar(id: string): Promise<CancelamentoFeriasColetivas> {
    return firstValueFrom(
      this.http.post<CancelamentoFeriasColetivas>(
        `/ferias-coletivas/${id}/cancelar`,
        null,
      ),
    );
  }
}
