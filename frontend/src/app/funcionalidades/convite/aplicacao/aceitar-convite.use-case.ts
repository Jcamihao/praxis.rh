import { inject, Injectable } from '@angular/core';
import { RepositorioConvite } from './repositorio-convite';

@Injectable({ providedIn: 'root' })
export class AceitarConviteUseCase {
  private readonly repositorio = inject(RepositorioConvite);

  executar(token: string, senha: string): Promise<void> {
    return this.repositorio.aceitar(token, senha);
  }
}
