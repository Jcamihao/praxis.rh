import type {
  ParcelaDecimo,
  ProgressaoDecimo,
  ReciboParcelaDecimo,
} from '../dominio/decimo-terceiro';

/** Porta do 13º (F7): progressão do ano e lançamento de parcela, fora da folha do mês. */
export abstract class RepositorioDecimoFolha {
  abstract progressao(
    empresaClienteId: string,
    ano: number,
  ): Promise<ProgressaoDecimo>;
  abstract lancarParcela(
    vinculoId: string,
    ano: number,
    parcela: ParcelaDecimo,
  ): Promise<ReciboParcelaDecimo>;
}
