import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { RepositorioConvite } from '../aplicacao/repositorio-convite';

@Injectable()
export class RepositorioConviteHttp extends RepositorioConvite {
  private readonly http = inject(HttpClient);

  aceitar(token: string, senha: string): Promise<void> {
    return firstValueFrom(
      this.http.post<void>('/publico/convite/aceitar', { token, senha }),
    );
  }
}
