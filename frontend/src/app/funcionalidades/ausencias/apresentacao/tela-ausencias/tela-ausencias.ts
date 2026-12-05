import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { contar } from '../../../../compartilhado/contar';
import { formatarPeriodoIso } from '../../../../compartilhado/data-iso';
import { rotuloTipoAusencia } from '../../../../compartilhado/rotulo-tipo-ausencia';
import {
  marcasDoEixo,
  podeDesfazerDecisao,
  posicaoHoje,
  type NovoPedido,
} from '../../dominio/ausencias';
import { DialogoNovoPedido } from './dialogo-novo-pedido/dialogo-novo-pedido';
import {
  TelaAusenciasService,
  type ItemPedido,
} from './tela-ausencias.service';

/** Ausências (design "Ausências"): pedidos, calendário de 49 dias e saldos de férias. */
@Component({
  selector: 'prax-tela-ausencias',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DialogoNovoPedido, RouterLink],
  providers: [TelaAusenciasService],
  templateUrl: './tela-ausencias.html',
  styleUrl: './tela-ausencias.scss',
})
export class TelaAusencias {
  protected readonly servico = inject(TelaAusenciasService);
  protected readonly contar = contar;
  protected readonly formatarPeriodoIso = formatarPeriodoIso;
  protected readonly rotuloTipoAusencia = rotuloTipoAusencia;
  protected readonly marcas = computed(() => marcasDoEixo(this.servico.de()));
  protected readonly hojePct = computed(() =>
    posicaoHoje(this.servico.de(), this.servico.hoje()),
  );

  constructor() {
    void this.servico.atualizar();
  }

  protected rotuloBarra(barra: {
    tipo: string;
    inicio: string;
    fim: string;
    situacao: string;
  }): string {
    const situacao = barra.situacao === 'PEDIDA' ? 'pedida' : 'aprovada';
    return `${rotuloTipoAusencia(barra.tipo)}, ${formatarPeriodoIso(barra.inicio, barra.fim)}, ${situacao}`;
  }

  protected podeDesfazer(inicio: string): boolean {
    return podeDesfazerDecisao(inicio, this.servico.hoje());
  }

  protected rotuloStatus(item: ItemPedido): string {
    if (item.status === 'ACEITO') return 'Aceito';
    if (item.status === 'RECUSADO') return 'Recusado';
    return 'Aguardando decisão';
  }

  protected salvarNovo(novo: NovoPedido): void {
    void this.servico.criarPedido(novo);
  }

  protected numeroSecao(indice: number): string {
    return String(indice + 1).padStart(2, '0');
  }

  protected aceitar(item: ItemPedido): void {
    void this.servico.decidir(item, 'aprovar');
  }

  protected recusar(item: ItemPedido): void {
    void this.servico.decidir(item, 'recusar');
  }

  protected desfazer(item: ItemPedido): void {
    void this.servico.desfazer(item);
  }
}
