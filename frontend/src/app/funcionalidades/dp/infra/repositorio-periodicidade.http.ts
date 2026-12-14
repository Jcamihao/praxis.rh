import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { RepositorioPeriodicidade } from '../aplicacao/repositorio-periodicidade';
import type {
  NovoOverridePeriodicidade,
  OverridePeriodicidade,
  PeriodicidadeAplicavel,
} from '../dominio/periodicidade';
import { paramsDe } from './parametros-http';

/** Adaptador HTTP da periodicidade. */
@Injectable()
export class RepositorioPeriodicidadeHttp extends RepositorioPeriodicidade {
  private readonly http = inject(HttpClient);

  aplicavel(empresaClienteId: string): Promise<PeriodicidadeAplicavel> {
    return firstValueFrom(
      this.http.get<PeriodicidadeAplicavel>('/dp/periodicidade', {
        params: paramsDe({ empresaClienteId }),
      }),
    );
  }

  async listarOverrides(
    empresaClienteId?: string,
  ): Promise<OverridePeriodicidade[]> {
    const resposta = await firstValueFrom(
      this.http.get<{ itens: OverridePeriodicidade[] }>(
        '/dp/periodicidade/overrides',
        { params: paramsDe({ empresaClienteId }) },
      ),
    );
    return resposta.itens;
  }

  registrarOverride(
    novo: NovoOverridePeriodicidade,
  ): Promise<OverridePeriodicidade> {
    return firstValueFrom(
      this.http.post<OverridePeriodicidade>(
        '/dp/periodicidade/overrides',
        novo,
      ),
    );
  }
}
