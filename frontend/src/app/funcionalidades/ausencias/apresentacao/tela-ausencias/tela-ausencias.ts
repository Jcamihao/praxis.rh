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
import { Icone } from '../../../../compartilhado/icone/icone';
import { dataPorExtenso } from '../../../lembretes/dominio/lembrete';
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
import { CalendarioAusencias } from './calendario-ausencias/calendario-ausencias';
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
  imports: [
    AvisoErro,
    CalendarioAusencias,
    DialogoNovoPedido,
    Icone,
    RouterLink,
  ],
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

  protected readonly subtituloHoje = computed(() =>
    this.servico.hoje() ? dataPorExtenso(this.servico.hoje()) : '',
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
