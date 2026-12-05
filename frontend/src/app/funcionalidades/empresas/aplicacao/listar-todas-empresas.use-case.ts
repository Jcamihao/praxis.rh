import { inject, Injectable } from '@angular/core';
import type { Empresa } from '../dominio/empresa';
import { ListarEmpresasUseCase } from './listar-empresas.use-case';

/** Maior limite que a API aceita em GET /empresas (CONTRATO-R1: limite de 1 a 50). */
export const LIMITE_EMPRESAS_POR_PAGINA = 50;
/** Trava contra laço sem fim se a API devolver total inconsistente. */
const MAXIMO_DE_PAGINAS = 40;

/** Todas as empresas do escritório, página a página, para listas de escolha (sem truncar em 50). */
@Injectable({ providedIn: 'root' })
export class ListarTodasEmpresasUseCase {
  private readonly listar = inject(ListarEmpresasUseCase);

  async executar(): Promise<Empresa[]> {
    const todas: Empresa[] = [];
    for (let pagina = 1; pagina <= MAXIMO_DE_PAGINAS; pagina++) {
      const resposta = await this.listar.executar(
        pagina,
        LIMITE_EMPRESAS_POR_PAGINA,
      );
      todas.push(...resposta.itens);
      if (resposta.itens.length === 0 || todas.length >= resposta.total) break;
    }
    return todas;
  }
}
