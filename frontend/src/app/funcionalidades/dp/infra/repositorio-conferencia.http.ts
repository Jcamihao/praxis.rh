import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { RepositorioConferencia } from '../aplicacao/repositorio-conferencia';
import type {
  Conferencia,
  IndicadorMes,
  SerieIndicadores,
} from '../dominio/conferencia';

/** Adaptador HTTP da conferência. Sem regra: monta URL e parâmetros. */
@Injectable()
export class RepositorioConferenciaHttp extends RepositorioConferencia {
  private readonly http = inject(HttpClient);

  obterConferencia(
    empresaClienteId: string,
    competencia: string,
  ): Promise<Conferencia> {
    return firstValueFrom(
      this.http.get<Conferencia>(
        `/dp/conferencia/${empresaClienteId}/${competencia}`,
      ),
    );
  }

  registrar(
    empresaClienteId: string,
    competencia: string,
  ): Promise<IndicadorMes> {
    return firstValueFrom(
      this.http.post<IndicadorMes>(
        `/dp/conferencia/${empresaClienteId}/${competencia}/registro`,
        null,
      ),
    );
  }

  listarIndicadores(
    empresaClienteId: string,
    meses?: number,
  ): Promise<SerieIndicadores> {
    const params: Record<string, string> =
      meses === undefined ? {} : { meses: String(meses) };
    return firstValueFrom(
      this.http.get<SerieIndicadores>(
        `/dp/conferencia/${empresaClienteId}/indicadores`,
        { params },
      ),
    );
  }
}
