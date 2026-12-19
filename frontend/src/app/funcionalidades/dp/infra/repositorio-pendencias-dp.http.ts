import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { RepositorioPendenciasDp } from '../aplicacao/repositorio-pendencias-dp';
import type {
  EstadoPendencia,
  ListaSugerida,
  PendenciaDto,
  ReciboAceitePendencia,
  ReciboDispensaPendencia,
} from '../dominio/pendencia';
import { paramsDe } from './parametros-http';

/** Adaptador HTTP das pendências sugeridas (rotas de lembretes, usadas pelo DP). */
@Injectable()
export class RepositorioPendenciasDpHttp extends RepositorioPendenciasDp {
  private readonly http = inject(HttpClient);

  /** O servidor devolve `{ itens, total, ilegiveis }`; aceita também a lista pura (ilegíveis = 0). */
  async listar(estado: EstadoPendencia): Promise<ListaSugerida> {
    const resposta = await firstValueFrom(
      this.http.get<PendenciaDto[] | Partial<ListaSugerida>>(
        '/lembretes/sugeridos',
        { params: paramsDe({ estado }) },
      ),
    );
    return Array.isArray(resposta)
      ? { itens: resposta, ilegiveis: 0 }
      : { itens: resposta.itens ?? [], ilegiveis: resposta.ilegiveis ?? 0 };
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
