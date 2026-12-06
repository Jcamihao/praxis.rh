import { inject, Injectable } from '@angular/core';
import type { Pagina } from '../../../compartilhado/pagina';
import type { AdmissaoPainel } from '../dominio/admissao-painel';
import type { FiltroLista } from './repositorio-admissoes';
import { RepositorioAdmissoes } from './repositorio-admissoes';

export type ResultadoLista = Pagina<AdmissaoPainel> & { limitado: boolean };

/**
 * Lista simples ou busca, conforme o termo (CONTRATO-R3-BUSCA: o termo vai
 * no corpo do POST, nunca na URL). Termo só em branco não é busca.
 */
@Injectable({ providedIn: 'root' })
export class ListarAdmissoesUseCase {
  private readonly repositorio = inject(RepositorioAdmissoes);

  async executar(filtro: FiltroLista, termo: string): Promise<ResultadoLista> {
    const termoLimpo = termo.trim();
    if (!termoLimpo) {
      const pagina = await this.repositorio.listar(filtro);
      return { ...pagina, limitado: false };
    }
    return this.repositorio.buscar({ ...filtro, termo: termoLimpo });
  }
}
