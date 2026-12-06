import { inject, Injectable } from '@angular/core';
import type { Perfil } from '../dominio/perfil';
import { RepositorioSessao } from './repositorio-sessao';
import { SessaoStore } from './sessao.store';

@Injectable({ providedIn: 'root' })
export class ObterPerfilUseCase {
  private readonly repositorio = inject(RepositorioSessao);
  private readonly sessao = inject(SessaoStore);

  async executar(): Promise<Perfil> {
    const perfil = await this.repositorio.perfil();
    this.sessao.definir(perfil);
    return perfil;
  }
}
