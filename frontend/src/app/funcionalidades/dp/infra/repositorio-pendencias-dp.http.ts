import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { RepositorioPendenciasDp } from '../aplicacao/repositorio-pendencias-dp';
import type {
  EstadoPendencia,
  PendenciaDto,
  ReciboAceitePendencia,
  ReciboDispensaPendencia,
} from '../dominio/pendencia';
import { paramsDe } from './parametros-http';

/** Adaptador HTTP das pendências sugeridas (rotas de lembretes, usadas pelo DP). */
@Injectable()
export class RepositorioPendenciasDpHttp extends RepositorioPendenciasDp {
  private readonly http = inject(HttpClient);

  listar(estado: EstadoPendencia): Promise<PendenciaDto[]> {
    return firstValueFrom(
      this.http.get<PendenciaDto[]>('/lembretes/sugeridos', {
        params: paramsDe({ estado }),
      }),
    );
  }

  aceitar(id: string): Promise<ReciboAceitePendencia> {
    return firstValueFrom(
      this.http.post<ReciboAceitePendencia>(
        `/lembretes/sugeridos/${id}/aceitar`,
        null,
      ),
    );
  }

  dispensar(id: string): Promise<ReciboDispensaPendencia> {
    return firstValueFrom(
      this.http.post<ReciboDispensaPendencia>(
        `/lembretes/sugeridos/${id}/dispensar`,
        null,
      ),
    );
  }
}
