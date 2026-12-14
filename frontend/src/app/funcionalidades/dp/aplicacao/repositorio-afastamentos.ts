import type {
  AfastamentoDto,
  FiltroAfastamentos,
  ListaAfastamentos,
  NovoAfastamento,
  Prorrogacao,
} from '../dominio/afastamento';

/** Porta dos afastamentos do DP (rotas /dp/afastamentos). */
export abstract class RepositorioAfastamentos {
  abstract listar(filtro: FiltroAfastamentos): Promise<ListaAfastamentos>;
  abstract registrar(novo: NovoAfastamento): Promise<AfastamentoDto>;
  abstract obterPrazo(id: string): Promise<AfastamentoDto>;
  abstract encerrar(id: string, fim: string): Promise<AfastamentoDto>;
  abstract prorrogar(
    id: string,
    prorrogacao: Prorrogacao,
  ): Promise<AfastamentoDto>;
}
