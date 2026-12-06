import type { Perfil } from '../dominio/perfil';

export abstract class RepositorioSessao {
  abstract entrar(email: string, senha: string): Promise<Perfil>;
  abstract perfil(): Promise<Perfil>;
  abstract sair(): Promise<void>;
  abstract sairDeTodos(): Promise<void>;
  abstract renovar(): Promise<boolean>;
}
