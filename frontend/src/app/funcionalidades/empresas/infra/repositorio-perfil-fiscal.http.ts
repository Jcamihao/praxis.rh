import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { RepositorioPerfilFiscal } from '../aplicacao/repositorio-perfil-fiscal';
import type {
  CorpoPerfilContabil,
  PerfilContabil,
} from '../dominio/perfil-fiscal';

/** Adaptador HTTP do perfil fiscal. Sem regra: só URL e corpo. */
@Injectable()
export class RepositorioPerfilFiscalHttp extends RepositorioPerfilFiscal {
  private readonly http = inject(HttpClient);

  salvar(id: string, corpo: CorpoPerfilContabil): Promise<PerfilContabil> {
    return firstValueFrom(
      this.http.put<PerfilContabil>(`/empresas/${id}/perfil-contabil`, corpo),
    );
  }
}
