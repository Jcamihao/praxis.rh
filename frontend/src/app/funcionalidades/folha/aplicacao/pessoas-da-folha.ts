import { inject, Injectable } from '@angular/core';
import { CarregarPainelPessoasUseCase } from '../../pessoas/aplicacao/carregar-painel-pessoas.use-case';

export type PessoaDaFolha = { nome: string; cargo: string };

/**
 * Adaptador da lacuna do GET /folha/competencias/:id/linhas, que só devolve vinculoId.
 * Quando o backend passar a devolver pessoa {nome, cargo}, apague esta classe e leia direto da linha.
 */
@Injectable({ providedIn: 'root' })
export class PessoasDaFolha {
  private readonly painel = inject(CarregarPainelPessoasUseCase);

  async porVinculo(): Promise<Map<string, PessoaDaFolha>> {
    const dados = await this.painel.executar({ situacao: 'TODOS' });
    const mapa = new Map<string, PessoaDaFolha>();
    for (const area of dados.areas) {
      for (const pessoa of area.itens) {
        mapa.set(pessoa.vinculoId, { nome: pessoa.nome, cargo: pessoa.cargo });
      }
    }
    return mapa;
  }
}
