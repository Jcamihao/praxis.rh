import type {
  ConvencaoFolha,
  CorpoConvencao,
} from '../dominio/convencao-folha';

/** Porta das convenções coletivas (CONTRATO-FOLHA §5 e §6). Sem DELETE: encerra-se com a data fim. */
export abstract class RepositorioConvencoesFolha {
  abstract listar(empresaClienteId: string): Promise<ConvencaoFolha[]>;
  abstract criar(
    empresaClienteId: string,
    corpo: CorpoConvencao,
  ): Promise<ConvencaoFolha>;
  abstract atualizar(
    id: string,
    corpo: CorpoConvencao,
  ): Promise<ConvencaoFolha>;
}
