import type {
  CorpoGravarMestre,
  MestreFolha,
  MestreGerado,
} from '../dominio/mestre-folha';

/** Porta do mestre da folha da pessoa (CONTRATO-FOLHA §6): um por vínculo. */
export abstract class RepositorioMestreFolha {
  /** Null quando o vínculo ainda não tem mestre (o backend responde 404). */
  abstract obter(vinculoId: string): Promise<MestreFolha | null>;
  abstract gravar(
    vinculoId: string,
    corpo: CorpoGravarMestre,
  ): Promise<MestreFolha>;
  /** Gera o mestre da admissão do vínculo; só o CBO é obrigatório (409 se o mestre já existe). O recibo traz o que falta (A2). */
  abstract gerar(vinculoId: string, cbo: string): Promise<MestreGerado>;
}
