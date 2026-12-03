import type { Pagina } from '../../../compartilhado/pagina';
import type {
  AdmissaoCriada,
  AdmissaoPainel,
  NovaAdmissao,
} from '../dominio/admissao-painel';
import type { StatusAdmissao } from '../dominio/status-admissao';

export type FiltroLista = {
  status?: StatusAdmissao;
  pagina: number;
  limite: number;
};

export type BuscaAdmissoes = FiltroLista & { termo: string };

/** Porta da lista do painel. O que falta de ação entra na Task 6. */
export abstract class RepositorioAdmissoes {
  abstract listar(filtro: FiltroLista): Promise<Pagina<AdmissaoPainel>>;
  abstract buscar(
    filtro: BuscaAdmissoes,
  ): Promise<Pagina<AdmissaoPainel> & { limitado: boolean }>;
  abstract criar(dados: NovaAdmissao): Promise<AdmissaoCriada>;
}
