import { inject, Injectable } from '@angular/core';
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
} from './repositorio-usuarios';

@Injectable({ providedIn: 'root' })
export class ListarUsuariosUseCase {
  private readonly repositorio = inject(RepositorioUsuarios);

  executar(): Promise<Usuario[]> {
    return this.repositorio.listar();
  }
}

@Injectable({ providedIn: 'root' })
export class CriarUsuarioUseCase {
  private readonly repositorio = inject(RepositorioUsuarios);

  executar(novo: DadosNovoUsuario): Promise<ReciboNovoUsuario> {
    return this.repositorio.criar({
      ...novo,
      nome: novo.nome.trim(),
      email: novo.email.trim(),
    });
  }
}

@Injectable({ providedIn: 'root' })
export class AlterarUsuarioUseCase {
  private readonly repositorio = inject(RepositorioUsuarios);

  executar(id: string, alteracao: AlteracaoUsuario): Promise<void> {
    return this.repositorio.alterar(id, alteracao);
  }
}

@Injectable({ providedIn: 'root' })
export class DesativarUsuarioUseCase {
  private readonly repositorio = inject(RepositorioUsuarios);

  executar(id: string): Promise<void> {
    return this.repositorio.alterar(id, { ativo: false });
  }
}

@Injectable({ providedIn: 'root' })
export class ReativarUsuarioUseCase {
  private readonly repositorio = inject(RepositorioUsuarios);

  executar(id: string): Promise<ReciboConvite> {
    return this.repositorio.reativar(id);
  }
}

@Injectable({ providedIn: 'root' })
export class ListarResponsaveisUseCase {
  private readonly repositorio = inject(RepositorioUsuarios);

  executar(): Promise<ResponsavelUsuario[]> {
    return this.repositorio.listarResponsaveis();
  }
}

@Injectable({ providedIn: 'root' })
export class ReenviarConviteUseCase {
  private readonly repositorio = inject(RepositorioUsuarios);

  executar(id: string): Promise<ReciboConvite> {
    return this.repositorio.reenviarConvite(id);
  }
}
