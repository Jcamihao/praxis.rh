import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import type {
  AlteracaoUsuario,
  DadosNovoUsuario,
  ResponsavelUsuario,
  Usuario,
} from '../dominio/usuario';
import {
  RepositorioUsuarios,
  type ReciboConvite,
  type ReciboNovoUsuario,
} from '../aplicacao/repositorio-usuarios';

/** Adaptador HTTP dos usuários. Sem regra: monta URL e corpo. */
@Injectable()
export class RepositorioUsuariosHttp extends RepositorioUsuarios {
  private readonly http = inject(HttpClient);

  listar(): Promise<Usuario[]> {
    return firstValueFrom(this.http.get<Usuario[]>('/usuarios'));
  }

  criar(novo: DadosNovoUsuario): Promise<ReciboNovoUsuario> {
    return firstValueFrom(this.http.post<ReciboNovoUsuario>('/usuarios', novo));
  }

  alterar(id: string, alteracao: AlteracaoUsuario): Promise<void> {
    return firstValueFrom(this.http.patch<void>(`/usuarios/${id}`, alteracao));
  }

  reenviarConvite(id: string): Promise<ReciboConvite> {
    return firstValueFrom(
      this.http.post<ReciboConvite>(`/convites/${id}/reenviar`, null),
    );
  }

  listarResponsaveis(): Promise<ResponsavelUsuario[]> {
    return firstValueFrom(
      this.http.get<ResponsavelUsuario[]>('/usuarios/responsaveis'),
    );
  }

  reativar(id: string): Promise<ReciboConvite> {
    return firstValueFrom(
      this.http.post<ReciboConvite>(`/usuarios/${id}/reativar`, null),
    );
  }
}
