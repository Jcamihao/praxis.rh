import type {
  CorpoRescisao,
  ReciboRescisao,
  ResultadoRescisao,
} from '../dominio/rescisao';

/** Porta da rescisão (F8): simular não grava; gravar guarda só o cálculo, não desliga a pessoa. */
export abstract class RepositorioRescisaoFolha {
  abstract simular(corpo: CorpoRescisao): Promise<ResultadoRescisao>;
  abstract gravar(corpo: CorpoRescisao): Promise<ReciboRescisao>;
}
