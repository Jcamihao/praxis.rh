import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';
import { Icone } from '../../../../compartilhado/icone/icone';
import { RouterLink } from '@angular/router';
import { contar } from '../../../../compartilhado/contar';
import { formatarPeriodoIso } from '../../../../compartilhado/data-iso';
import { periodoCurto } from './rotulos-ausencias';
import { rotuloTipoAusencia } from '../../../../compartilhado/rotulo-tipo-ausencia';
import {
  marcasDoEixo,
  DIAS_JANELA,
  somarDias,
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
import { SessaoStore } from '../../../auth/aplicacao/sessao.store';
import { temReflexoEstimado } from '../../dominio/reflexo';
import { DialogoReflexo } from './dialogo-reflexo/dialogo-reflexo';

const MES_FORMATADOR = new Intl.DateTimeFormat('pt-BR', {
  month: 'long',
  timeZone: 'UTC',
});

/** Ausências (design "Ausências"): pedidos, calendário de 49 dias e saldos de férias. */
@Component({
  selector: 'prax-tela-ausencias',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AvisoErro,
    CalendarioAusencias,
    DialogoNovoPedido,
    DialogoReflexo,
    Icone,
    RouterLink,
  ],
  providers: [TelaAusenciasService],
  templateUrl: './tela-ausencias.html',
  styleUrl: './tela-ausencias.scss',
})
export class TelaAusencias {
  protected readonly servico = inject(TelaAusenciasService);
  /** Reflexo na folha só aparece com o módulo FOLHA ligado. */
  protected readonly comFolha = inject(SessaoStore).temModulo('FOLHA');
  /** Pedido com o diálogo "Reflexo na folha" aberto. */
  protected readonly pedidoReflexo = signal<ItemPedido | null>(null);
  protected readonly contar = contar;
  protected readonly periodoCurto = periodoCurto;
  protected readonly formatarPeriodoIso = formatarPeriodoIso;
  protected readonly textoDaJanela = computed(() => {
    const inicio = this.servico.de();
    if (!inicio) return '';
    const fim = somarDias(inicio, DIAS_JANELA - 1);
    const mes = (dia: string) =>
      MES_FORMATADOR.format(new Date(`${dia}T00:00:00Z`));
    return ` de ${mes(inicio)} e ${mes(fim)}`;
  });
  protected readonly areaPorVinculo = computed(
    () =>
      new Map(
        this.servico.pessoas().map((pessoa) => [pessoa.vinculoId, pessoa.area]),
      ),
  );
  protected readonly rotuloDePedidos = computed(() => {
    const quantidade = this.servico.pendentes();
    return quantidade ? `${quantidade} para revisar` : 'Tudo revisado.';
  });
  protected readonly rotuloTipoAusencia = rotuloTipoAusencia;
  protected readonly marcas = computed(() => marcasDoEixo(this.servico.de()));
  protected readonly hojePct = computed(() =>
    posicaoHoje(this.servico.de(), this.servico.hoje()),
  );

  constructor() {
    void this.servico.atualizar();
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

  protected aceitar(item: ItemPedido): void {
    void this.servico.decidir(item, 'aprovar');
  }

  protected recusar(item: ItemPedido): void {
    void this.servico.decidir(item, 'recusar');
  }

  /** Botão "Ver reflexo na folha": só pedido pendente de falta ou férias, com o módulo FOLHA ligado. */
  protected podeVerReflexo(item: ItemPedido): boolean {
    return (
      this.comFolha &&
      item.status === 'PENDENTE' &&
      temReflexoEstimado(item.tipo)
    );
  }

  protected abrirReflexo(item: ItemPedido): void {
    this.pedidoReflexo.set(item);
  }

  protected fecharReflexo(): void {
    this.pedidoReflexo.set(null);
  }

  protected desfazer(item: ItemPedido): void {
    void this.servico.desfazer(item);
  }
}
