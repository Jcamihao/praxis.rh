/** Porta do aceite do convite. Rota pública: sem sessão. */
export abstract class RepositorioConvite {
  abstract aceitar(token: string, senha: string): Promise<void>;
}
