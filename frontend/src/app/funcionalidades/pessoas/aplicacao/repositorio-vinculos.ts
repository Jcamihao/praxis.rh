import type {
  AlteracaoHistorico,
  EstabilidadeVinculo,
  ExcecaoVinculo,
  ValoresNaData,
} from '../dominio/vinculos-leitura';

/** Porta da leitura do vínculo: histórico, estabilidade, exceções e "como era neste dia". */
export abstract class RepositorioVinculos {
  abstract historico(vinculoId: string): Promise<AlteracaoHistorico[]>;
  abstract estabilidade(vinculoId: string): Promise<EstabilidadeVinculo>;
  abstract excecoes(vinculoId: string): Promise<ExcecaoVinculo[]>;
  abstract naData(vinculoId: string, data: string): Promise<ValoresNaData>;
}
