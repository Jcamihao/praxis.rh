import { inject, Injectable } from '@angular/core';
import { CarregarPainelPessoasUseCase } from '../../pessoas/aplicacao/carregar-painel-pessoas.use-case';
import type {
  PedidoDto,
  ItemCalendario,
  ResumoAusencias,
  SaldoFerias,
} from '../dominio/ausencias';
import { RepositorioAusencias } from './repositorio-ausencias';

export type PainelAusencias = {
  resumo: ResumoAusencias;
  pedidos: PedidoDto[];
  calendario: ItemCalendario[];
  saldos: SaldoFerias[];
  /** Nome por vínculo: a API de ausências devolve só ids. */
  nomes: Map<string, string>;
};

/** Carrega a tela Ausências em paralelo e junta os nomes vindos de Pessoas. */
@Injectable({ providedIn: 'root' })
export class CarregarAusenciasUseCase {
  private readonly repositorio = inject(RepositorioAusencias);
  private readonly pessoas = inject(CarregarPainelPessoasUseCase);

  async executar(de: string, ate: string): Promise<PainelAusencias> {
    const [resumo, pedidos, calendario, saldos, painel] = await Promise.all([
      this.repositorio.resumo(),
      this.repositorio.pedidos('PEDIDA'),
      this.repositorio.calendario(de, ate),
      this.repositorio.saldos(4),
      this.pessoas.executar({ situacao: 'TODOS' }),
    ]);
    const nomes = new Map<string, string>();
    for (const area of painel.areas) {
      for (const pessoa of area.itens) nomes.set(pessoa.vinculoId, pessoa.nome);
    }
    return { resumo, pedidos, calendario, saldos, nomes };
  }
}
