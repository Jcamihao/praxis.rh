import type { CustosEmpresa } from '../dominio/custos';

/** Porta dos custos (F9): leitura do ano por empresa. Nada aqui é guia de recolhimento. */
export abstract class RepositorioCustosFolha {
  abstract custos(
    empresaClienteId: string,
    ano: number,
  ): Promise<CustosEmpresa>;
}
