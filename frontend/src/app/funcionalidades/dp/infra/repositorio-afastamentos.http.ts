import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import type {
  AfastamentoDto,
  FiltroAfastamentos,
  ListaAfastamentos,
  NovoAfastamento,
  Prorrogacao,
} from '../dominio/afastamento';
import { RepositorioAfastamentos } from '../aplicacao/repositorio-afastamentos';
import { paramsDe } from './parametros-http';

/** Adaptador HTTP dos afastamentos. Sem regra: monta URL, query e corpo. */
@Injectable()
export class RepositorioAfastamentosHttp extends RepositorioAfastamentos {
  private readonly http = inject(HttpClient);

  listar(filtro: FiltroAfastamentos): Promise<ListaAfastamentos> {
    return firstValueFrom(
      this.http.get<ListaAfastamentos>('/dp/afastamentos', {
        params: paramsDe({
          vinculoId: filtro.vinculoId,
          estado: filtro.estado,
        }),
      }),
    );
  }

  registrar(novo: NovoAfastamento): Promise<AfastamentoDto> {
    return firstValueFrom(
      this.http.post<AfastamentoDto>('/dp/afastamentos', novo),
    );
  }

  obterPrazo(id: string): Promise<AfastamentoDto> {
    return firstValueFrom(
      this.http.get<AfastamentoDto>(`/dp/afastamentos/${id}/prazo`),
    );
  }

  encerrar(id: string, fim: string): Promise<AfastamentoDto> {
    return firstValueFrom(
      this.http.patch<AfastamentoDto>(`/dp/afastamentos/${id}/fim`, { fim }),
    );
  }

  prorrogar(id: string, prorrogacao: Prorrogacao): Promise<AfastamentoDto> {
    return firstValueFrom(
      this.http.post<AfastamentoDto>(
        `/dp/afastamentos/${id}/prorrogacoes`,
        prorrogacao,
      ),
    );
  }
}
