import { inject, Injectable } from '@angular/core';
import type { Perfil } from '../dominio/perfil';
import { RepositorioSessao } from './repositorio-sessao';
import { SessaoStore } from './sessao.store';

@Injectable({ providedIn: 'root' })
export class EntrarUseCase {
  private readonly repositorio = inject(RepositorioSessao);
  private readonly sessao = inject(SessaoStore);

  async executar(email: string, senha: string): Promise<Perfil> {
    const perfil = await this.repositorio.entrar(email, senha);
    this.sessao.definir(perfil);
    return perfil;
  }
}
