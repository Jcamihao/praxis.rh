import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  Injector,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { contar } from '../../../../compartilhado/contar';
import { formatarPeriodoIso } from '../../../../compartilhado/data-iso';
import { rotuloTipoAusencia } from '../../../../compartilhado/rotulo-tipo-ausencia';
import {
  marcasDoEixo,
  podeDesfazerDecisao,
  posicaoHoje,
  type LinhaGantt,
  type NovoPedido,
} from '../../dominio/ausencias';
import { DialogoNovoPedido } from './dialogo-novo-pedido/dialogo-novo-pedido';
import {
  TelaAusenciasService,
  type ItemPedido,
} from './tela-ausencias.service';
import { AvisoErro } from '../../../../compartilhado/aviso-erro/aviso-erro';

/** Ausências (design "Ausências"): pedidos, calendário de 49 dias e saldos de férias. */
@Component({
  selector: 'prax-tela-ausencias',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AvisoErro, DialogoNovoPedido, RouterLink],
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

  private readonly elemento = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injetor = inject(Injector);
  private readonly destruir = inject(DestroyRef);

  constructor() {
    void this.servico.atualizar();
    // Mede o trilho depois de cada redesenho das linhas e quando a tela muda de largura.
    effect(() => {
      this.servico.linhas();
      afterNextRender(() => this.medirTrilho(), { injector: this.injetor });
    });
    afterNextRender(
      () => {
        if (typeof ResizeObserver === 'undefined') return;
        const observador = new ResizeObserver(() => this.medirTrilho());
        observador.observe(this.elemento.nativeElement);
        this.destruir.onDestroy(() => observador.disconnect());
      },
      { injector: this.injetor },
    );
  }

  private medirTrilho(): void {
    const trilho =
      this.elemento.nativeElement.querySelector<HTMLElement>('.trilho');
    const largura = trilho?.clientWidth ?? 0;
    this.servico.larguraTrilho.set(largura > 0 ? largura : undefined);
  }

  /** Subtítulo do nome no calendário: tipo e situação da primeira barra (design: "Férias, pendente"). */
  protected subtituloLinha(linha: LinhaGantt): string {
    const barra = linha.barras[0];
    const situacao = barra.situacao === 'PEDIDA' ? 'pendente' : 'aprovada';
    return `${rotuloTipoAusencia(barra.tipo)}, ${situacao}`;
  }

  protected primeiroEixo(esquerdaPct: number): boolean {
    return esquerdaPct === 0;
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
