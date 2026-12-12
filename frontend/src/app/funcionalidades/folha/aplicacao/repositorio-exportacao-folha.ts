import type {
  ArquivosExportacao,
  CorpoExportacao,
} from '../dominio/exportacao';

/** Porta da exportação canônica (F10): só competência FECHADA sai. */
export abstract class RepositorioExportacaoFolha {
  abstract exportar(corpo: CorpoExportacao): Promise<ArquivosExportacao>;
}
