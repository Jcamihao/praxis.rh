import type {
  CorpoPerfilContabil,
  PerfilContabil,
} from '../dominio/perfil-fiscal';

/** Porta do perfil fiscal (CONTRATO-R1 §5.6). Separada de RepositorioEmpresas para não mexer nos contratos existentes. */
export abstract class RepositorioPerfilFiscal {
  abstract salvar(
    id: string,
    corpo: CorpoPerfilContabil,
  ): Promise<PerfilContabil>;
}
