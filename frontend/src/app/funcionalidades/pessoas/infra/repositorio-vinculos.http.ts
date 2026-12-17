import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { RepositorioVinculos } from '../aplicacao/repositorio-vinculos';
import type {
  AlteracaoHistorico,
  EstabilidadeVinculo,
  ExcecaoVinculo,
  ValoresNaData,
} from '../dominio/vinculos-leitura';

/** Adaptador HTTP da leitura do vínculo. Sem regra: monta URL e query. */
@Injectable()
export class RepositorioVinculosHttp extends RepositorioVinculos {
  private readonly http = inject(HttpClient);

  historico(vinculoId: string): Promise<AlteracaoHistorico[]> {
    return firstValueFrom(
      this.http.get<AlteracaoHistorico[]>(`/vinculos/${vinculoId}/historico`),
    );
  }

  estabilidade(vinculoId: string): Promise<EstabilidadeVinculo> {
    return firstValueFrom(
      this.http.get<EstabilidadeVinculo>(`/vinculos/${vinculoId}/estabilidade`),
    );
  }

  excecoes(vinculoId: string): Promise<ExcecaoVinculo[]> {
    return firstValueFrom(
      this.http.get<ExcecaoVinculo[]>(`/vinculos/${vinculoId}/excecoes`),
    );
  }

  naData(vinculoId: string, data: string): Promise<ValoresNaData> {
    return firstValueFrom(
      this.http.get<ValoresNaData>(`/vinculos/${vinculoId}/na-data`, {
        params: { data },
      }),
    );
  }
}
