import type { VisaoFolhaPonto } from '../dominio/folha-ponto';

/** Porta da leitura do ponto como a folha vê o mês. Só leitura. */
export abstract class RepositorioVisaoFolha {
  abstract visao(
    vinculoId: string,
    ano: number,
    mes: number,
  ): Promise<VisaoFolhaPonto>;
}
