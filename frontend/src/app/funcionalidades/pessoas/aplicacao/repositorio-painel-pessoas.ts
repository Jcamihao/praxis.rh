import type { FiltroPainel, PainelPessoas } from '../dominio/painel';

export abstract class RepositorioPainelPessoas {
  abstract painel(filtro: FiltroPainel): Promise<PainelPessoas>;
}
