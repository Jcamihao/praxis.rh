import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import type { Inicio } from '../dominio/inicio';
import { RepositorioInicio } from '../aplicacao/repositorio-inicio';

@Injectable()
export class RepositorioInicioHttp extends RepositorioInicio {
  private readonly http = inject(HttpClient);

  obter(): Promise<Inicio> {
    return firstValueFrom(this.http.get<Inicio>('/inicio'));
  }
}
