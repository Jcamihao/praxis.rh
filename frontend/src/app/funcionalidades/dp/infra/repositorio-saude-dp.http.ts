import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { RepositorioSaudeDp } from '../aplicacao/repositorio-saude-dp';
import type { ListaAtivosSemAso } from '../dominio/ativos-sem-aso';

/** Adaptador HTTP do retrato de saúde do DP. */
@Injectable()
export class RepositorioSaudeDpHttp extends RepositorioSaudeDp {
  private readonly http = inject(HttpClient);

  ativosSemAso(): Promise<ListaAtivosSemAso> {
    return firstValueFrom(
      this.http.get<ListaAtivosSemAso>('/dp/saude/ativos-sem-aso'),
    );
  }
}
