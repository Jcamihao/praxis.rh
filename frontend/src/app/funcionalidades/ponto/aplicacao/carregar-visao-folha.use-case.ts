import { inject, Injectable } from '@angular/core';
import type { MesPonto } from '../dominio/ponto';
import type { VisaoFolhaPonto } from '../dominio/folha-ponto';
import { RepositorioPonto } from './repositorio-ponto';
import { RepositorioVisaoFolha } from './repositorio-visao-folha';

export type LeituraFolhaMes = {
  visao: VisaoFolhaPonto;
  /** Mês do ponto (GET /ponto/:vinculoId) usado na coluna No ponto. */
  pontoMes: MesPonto;
};

/** Leitura da folha sobre o mês e o mês do ponto, em paralelo. Não grava nada. */
@Injectable()
export class CarregarVisaoFolhaUseCase {
  private readonly visaoFolha = inject(RepositorioVisaoFolha);
  private readonly ponto = inject(RepositorioPonto);

  async executar(vinculoId: string, mes: string): Promise<LeituraFolhaMes> {
    const ano = Number(mes.slice(0, 4));
    const numeroMes = Number(mes.slice(5, 7));
    const [visao, pontoMes] = await Promise.all([
      this.visaoFolha.visao(vinculoId, ano, numeroMes),
      this.ponto.mes(vinculoId, mes),
    ]);
    return { visao, pontoMes };
  }
}
