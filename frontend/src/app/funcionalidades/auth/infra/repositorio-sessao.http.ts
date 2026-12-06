import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { defaultIfEmpty, firstValueFrom } from 'rxjs';
import type { Perfil } from '../dominio/perfil';
import { RepositorioSessao } from '../aplicacao/repositorio-sessao';

@Injectable()
export class RepositorioSessaoHttp extends RepositorioSessao {
  private readonly http = inject(HttpClient);

  async entrar(email: string, senha: string): Promise<Perfil> {
    await firstValueFrom(this.http.post('/auth/login', { email, senha }));
    return this.perfil();
  }

  perfil(): Promise<Perfil> {
    return firstValueFrom(this.http.get<Perfil>('/auth/eu'));
  }

  async sair(): Promise<void> {
    // 204 sem corpo: sem defaultIfEmpty o firstValueFrom rejeita com EmptyError.
    await firstValueFrom(
      this.http.post('/auth/sair', null).pipe(defaultIfEmpty(null)),
    );
  }

  async sairDeTodos(): Promise<void> {
    await firstValueFrom(
      this.http.post('/auth/sair-de-todos', null).pipe(defaultIfEmpty(null)),
    );
  }

  renovar(): Promise<boolean> {
    return firstValueFrom(
      this.http.post('/auth/renovar', null).pipe(defaultIfEmpty(null)),
    ).then(
      () => true,
      () => false,
    );
  }
}
