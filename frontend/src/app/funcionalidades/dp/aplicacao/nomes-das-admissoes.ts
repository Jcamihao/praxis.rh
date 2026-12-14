import { inject, Injectable } from '@angular/core';
import { ListarAdmissoesUseCase } from '../../admissoes/aplicacao/listar-admissoes.use-case';
import type { StatusAdmissao } from '../../admissoes/dominio/status-admissao';

export type AdmissaoNomeada = {
  pessoaNome: string;
  cargo: string;
  empresaNome: string;
};

/** Maior limite que a API aceita em GET /admissoes. */
const LIMITE_POR_PAGINA = 50;
/** Trava contra laço sem fim se a API devolver total inconsistente. */
const MAXIMO_DE_PAGINAS = 40;
/** O checklist nasce quando a admissão é concluída: só estes estados têm checklist. */
const STATUS_COM_CHECKLIST: StatusAdmissao[] = ['COMPLETA', 'EXPORTADA'];

/** Pessoa, cargo e empresa por admissão para a tela de checklists (o checklist só traz o id da admissão). */
@Injectable({ providedIn: 'root' })
export class NomesDasAdmissoes {
  private readonly listar = inject(ListarAdmissoesUseCase);

  async carregar(): Promise<Map<string, AdmissaoNomeada>> {
    const mapa = new Map<string, AdmissaoNomeada>();
    for (const status of STATUS_COM_CHECKLIST) {
      await this.carregarStatus(status, mapa);
    }
    return mapa;
  }

  private async carregarStatus(
    status: StatusAdmissao,
    mapa: Map<string, AdmissaoNomeada>,
  ): Promise<void> {
    let lidas = 0;
    for (let pagina = 1; pagina <= MAXIMO_DE_PAGINAS; pagina++) {
      const resposta = await this.listar.executar(
        { status, pagina, limite: LIMITE_POR_PAGINA },
        '',
      );
      for (const item of resposta.itens) {
        mapa.set(item.id, {
          pessoaNome: item.pessoaNome,
          cargo: item.cargo,
          empresaNome: item.empresaNome,
        });
      }
      lidas += resposta.itens.length;
      if (resposta.itens.length === 0 || lidas >= resposta.total) break;
    }
  }
}
