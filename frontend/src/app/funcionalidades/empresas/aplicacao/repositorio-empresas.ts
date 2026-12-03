import type { Pagina } from '../../../compartilhado/pagina';

/** Empresa-cliente no resumo da lista (CONTRATO-R1 §5.2). */
export type EmpresaResumo = {
  id: string;
  nome: string;
  cnpj: string;
  criadoEm: string;
};

/**
 * Porta da área de Empresas. Nesta fase só o que a nova admissão consome;
 * obter/criar/modelo entram na Task 7.
 */
export abstract class RepositorioEmpresas {
  abstract listar(
    pagina: number,
    limite: number,
  ): Promise<Pagina<EmpresaResumo>>;
}
