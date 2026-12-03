import { inject, Injectable } from '@angular/core';
import { RepositorioSessao } from './repositorio-sessao';
import { SessaoStore } from './sessao.store';

@Injectable({ providedIn: 'root' })
export class SairUseCase {
  private readonly repositorio = inject(RepositorioSessao);
  private readonly sessao = inject(SessaoStore);

  async executar(): Promise<void> {
    try {
      await this.repositorio.sair();
    } finally {
      // Sem isso, um /auth/sair fora do ar prenderia a pessoa no painel.
      this.sessao.limpar();
    }
  }
}
