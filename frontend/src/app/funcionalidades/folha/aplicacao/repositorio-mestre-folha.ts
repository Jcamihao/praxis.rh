import type { CorpoGravarMestre, MestreFolha } from '../dominio/mestre-folha';

/** Porta do mestre da folha da pessoa (CONTRATO-FOLHA §6): um por vínculo. */
export abstract class RepositorioMestreFolha {
  /** Null quando o vínculo ainda não tem mestre (o backend responde 404). */
  abstract obter(vinculoId: string): Promise<MestreFolha | null>;
  abstract gravar(
    vinculoId: string,
    corpo: CorpoGravarMestre,
  ): Promise<MestreFolha>;
}
