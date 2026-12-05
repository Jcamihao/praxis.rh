import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import {
  RepositorioLembretes,
  type EdicaoLembrete,
  type NovoLembrete,
  type SituacaoListaLembretes,
} from '../aplicacao/repositorio-lembretes';
import type { Lembrete } from '../dominio/lembrete';

/** Adaptador HTTP do CONTRATO-LEMBRETES. Sem regra: monta URL, corpo e query. */
@Injectable()
export class RepositorioLembretesHttp extends RepositorioLembretes {
  private readonly http = inject(HttpClient);

  async listar(situacao: SituacaoListaLembretes): Promise<Lembrete[]> {
    const params = new HttpParams().set('situacao', situacao);
    const r = await firstValueFrom(
      this.http.get<{ itens: Lembrete[] }>('/lembretes', { params }),
    );
    return r.itens;
  }

  criar(novo: NovoLembrete): Promise<Lembrete> {
    return firstValueFrom(this.http.post<Lembrete>('/lembretes', novo));
  }

  editar(id: string, dados: EdicaoLembrete): Promise<Lembrete> {
    return firstValueFrom(this.http.patch<Lembrete>(`/lembretes/${id}`, dados));
  }

  concluir(id: string): Promise<Lembrete> {
    return firstValueFrom(
      this.http.post<Lembrete>(`/lembretes/${id}/concluir`, null),
    );
  }

  reabrir(id: string): Promise<Lembrete> {
    return firstValueFrom(
      this.http.post<Lembrete>(`/lembretes/${id}/reabrir`, null),
    );
  }

  apagar(id: string): Promise<void> {
    return firstValueFrom(this.http.delete<void>(`/lembretes/${id}`));
  }
}
