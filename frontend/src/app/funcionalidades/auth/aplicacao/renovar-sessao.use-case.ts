import { inject, Injectable } from '@angular/core';
import { RepositorioSessao } from './repositorio-sessao';
import { SessaoStore } from './sessao.store';

@Injectable({ providedIn: 'root' })
export class RenovarSessaoUseCase {
  private readonly repositorio = inject(RepositorioSessao);
  private readonly sessao = inject(SessaoStore);
  private emCurso: Promise<boolean> | null = null;

  executar(): Promise<boolean> {
    this.emCurso ??= this.repositorio
      .renovar()
      .then((renovada) => {
        if (!renovada) this.sessao.limpar();
        return renovada;
      })
      .finally(() => {
        this.emCurso = null;
      });
    return this.emCurso;
  }
}
