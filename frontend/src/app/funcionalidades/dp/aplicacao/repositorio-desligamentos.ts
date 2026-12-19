import type {
  DetalheDesligamento,
  EstadoDesligamento,
  MotivoDesligamento,
  PainelDesligamentos,
  ProcessoDesligamento,
} from '../dominio/desligamento';

export type ArquivoDossie = { conteudo: Blob; nomeArquivo: string };

/** Porta dos desligamentos assistidos (rotas /dp/desligamentos). */
export abstract class RepositorioDesligamentos {
  abstract listarPainel(empresaClienteId: string): Promise<PainelDesligamentos>;
  abstract obterDetalhe(vinculoId: string): Promise<DetalheDesligamento>;
  abstract definirMotivo(
    vinculoId: string,
    motivo: MotivoDesligamento | null,
  ): Promise<ProcessoDesligamento>;
  abstract definirPagamento(
    vinculoId: string,
    pagoEm: string | null,
  ): Promise<ProcessoDesligamento>;
  abstract definirEstado(
    vinculoId: string,
    estado: EstadoDesligamento,
  ): Promise<ProcessoDesligamento>;
  abstract baixarDossie(vinculoId: string): Promise<ArquivoDossie>;
}
