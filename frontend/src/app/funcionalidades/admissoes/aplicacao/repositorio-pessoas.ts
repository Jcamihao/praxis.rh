export type PessoaOpcao = { id: string; nome: string };

/**
 * O mínimo que a nova admissão precisa de pessoa (CONTRATO-R1 §5.6/§5.7).
 * Mora em admissoes porque é peça do fluxo de criação; não é funcionalidade
 * própria do painel nesta fase.
 */
export abstract class RepositorioPessoas {
  abstract buscar(termo: string): Promise<PessoaOpcao[]>;
  abstract criar(nome: string): Promise<PessoaOpcao>;
}
