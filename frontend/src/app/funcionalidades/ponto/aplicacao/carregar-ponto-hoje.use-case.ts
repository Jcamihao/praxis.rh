import { inject, Injectable } from '@angular/core';
import { CarregarPainelPessoasUseCase } from '../../pessoas/aplicacao/carregar-painel-pessoas.use-case';
import type { BancoEquipe, PendenciaPonto, PontoHoje } from '../dominio/ponto';
import { RepositorioPonto } from './repositorio-ponto';

export type PainelPontoHoje = {
  hoje: PontoHoje;
  pendencias: PendenciaPonto[];
  banco: BancoEquipe;
  nomes: Map<string, string>;
};

/** Carrega a tela Ponto em paralelo e junta os nomes vindos de Pessoas (a API de ponto devolve só ids). */
@Injectable({ providedIn: 'root' })
export class CarregarPontoHojeUseCase {
  private readonly repositorio = inject(RepositorioPonto);
  private readonly pessoas = inject(CarregarPainelPessoasUseCase);

  async executar(): Promise<PainelPontoHoje> {
    const [hoje, pendencias, banco, painel] = await Promise.all([
      this.repositorio.hoje(),
      this.repositorio.pendencias(),
      this.repositorio.bancoEquipe(),
      this.pessoas.executar({ situacao: 'TODOS' }),
    ]);
    const nomes = new Map<string, string>();
    for (const area of painel.areas) {
      for (const pessoa of area.itens) nomes.set(pessoa.vinculoId, pessoa.nome);
    }
    return { hoje, pendencias, banco, nomes };
  }
}
