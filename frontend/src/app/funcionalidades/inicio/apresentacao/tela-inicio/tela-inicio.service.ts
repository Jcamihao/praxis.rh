import {
  DestroyRef,
  inject,
  Injectable,
  signal,
  computed,
} from '@angular/core';
import { CarregarInicioUseCase } from '../../aplicacao/carregar-inicio.use-case';
import type {
  Inicio,
  PedidoInicio,
  PendenciaPonto,
} from '../../dominio/inicio';
import { dataPorExtenso, saudacao } from '../../dominio/saudacao';
import {
  mensagemDeErro,
  mensagemDeFalha,
} from '../../../../compartilhado/mensagem-erro';
import {
  hojeSaoPaulo,
  podeDesfazerDecisao,
} from '../../../ausencias/dominio/ausencias';
import { DecidirPedidoUseCase } from '../../../ausencias/aplicacao/decidir-pedido.use-case';
import { LembrarPendenciaPontoUseCase } from '../../../ponto/aplicacao/acoes-ponto.use-cases';

export type SituacaoPedidoInicio = 'PENDENTE' | 'ACEITO' | 'RECUSADO';
export type PedidoVisivel = PedidoInicio & { status: SituacaoPedidoInicio };

/** Estado da tela Início: carrega /inicio e as ações de pedido e de lembrete. */
@Injectable()
export class TelaInicioService {
  private readonly carregar = inject(CarregarInicioUseCase);
  private readonly decidirPedido = inject(DecidirPedidoUseCase);
  private readonly lembrarPendencia = inject(LembrarPendenciaPontoUseCase);
  private readonly destruir = inject(DestroyRef);
  private ultima = 0;
  private temporizadorAviso: ReturnType<typeof setTimeout> | null = null;
  readonly carregando = signal(true);
  readonly erro = signal<string | null>(null);
  readonly dados = signal<Inicio | null>(null);
  readonly saudacao = signal('');
  readonly dataExtenso = signal('');
  readonly hoje = signal('');
  readonly ocupado = signal<string | null>(null);
  readonly aviso = signal<string | null>(null);
  /** Aviso de falha de ação: fundo de erro (pastel rosa), não de sucesso. */
  readonly avisoErro = signal(false);
  private readonly decisoes = signal<
    Map<string, { pedido: PedidoInicio; status: 'ACEITO' | 'RECUSADO' }>
  >(new Map());
  private readonly lembretes = signal<Set<string>>(new Set());

  /** Pedidos da lista, com a decisão feita nesta visita (Aceito/Recusado com Desfazer). */
  readonly pedidos = computed<PedidoVisivel[]>(() => {
    const dados = this.dados();
    if (!dados) return [];
    const decisoes = this.decisoes();
    const pendentes: PedidoVisivel[] = dados.pedidosPendentes
      .filter((p) => !decisoes.has(p.id))
      .map((p) => ({ ...p, status: 'PENDENTE' }));
    const feitos: PedidoVisivel[] = [...decisoes.values()].map(
      ({ pedido, status }) => ({ ...pedido, status }),
    );
    return [...pendentes, ...feitos].sort((a, b) =>
      a.inicio.localeCompare(b.inicio),
    );
  });
  readonly pedidosPendentes = computed(
    () => this.pedidos().filter((p) => p.status === 'PENDENTE').length,
  );

  constructor() {
    this.destruir.onDestroy(() => {
      if (this.temporizadorAviso) clearTimeout(this.temporizadorAviso);
    });
  }

  async atualizar(): Promise<void> {
    const agora = new Date();
    this.saudacao.set(saudacao(agora));
    this.dataExtenso.set(dataPorExtenso(agora));
    this.hoje.set(hojeSaoPaulo(agora));
    const requisicao = ++this.ultima;
    if (!this.dados()) this.carregando.set(true);
    this.erro.set(null);
    try {
      const dados = await this.carregar.executar();
      if (requisicao === this.ultima) this.dados.set(dados);
    } catch (falha) {
      if (requisicao === this.ultima) {
        this.erro.set(
          mensagemDeErro(
            falha,
            'Não deu para carregar o início. Tente de novo.',
          ),
        );
      }
    } finally {
      if (requisicao === this.ultima) this.carregando.set(false);
    }
  }

  /** Aceitar ou recusar pedido; a decisão fica visível (com Desfazer) até a tela recarregar. */
  async decidir(
    pedido: PedidoVisivel,
    acao: 'aprovar' | 'recusar',
  ): Promise<void> {
    if (this.ocupado()) return;
    this.ocupado.set(pedido.id);
    try {
      await this.decidirPedido.executar(pedido.id, acao);
      const decisoes = new Map(this.decisoes());
      decisoes.set(pedido.id, {
        pedido,
        status: acao === 'aprovar' ? 'ACEITO' : 'RECUSADO',
      });
      this.decisoes.set(decisoes);
      await this.atualizar();
      this.mostrarAviso(
        acao === 'aprovar' ? 'Pedido aceito.' : 'Pedido recusado.',
      );
    } catch (falha) {
      this.mostrarAviso(
        mensagemDeFalha(falha, 'Não deu para decidir o pedido. Tente de novo.'),
        true,
      );
    } finally {
      this.ocupado.set(null);
    }
  }

  async desfazer(pedido: PedidoVisivel): Promise<void> {
    if (this.ocupado()) return;
    this.ocupado.set(pedido.id);
    try {
      await this.decidirPedido.executar(pedido.id, 'desfazer-decisao');
      const decisoes = new Map(this.decisoes());
      decisoes.delete(pedido.id);
      this.decisoes.set(decisoes);
      await this.atualizar();
      this.mostrarAviso('Decisão desfeita.');
    } catch (falha) {
      this.mostrarAviso(
        mensagemDeFalha(
          falha,
          'Não deu para desfazer a decisão. Tente de novo.',
        ),
        true,
      );
    } finally {
      this.ocupado.set(null);
    }
  }

  podeDesfazer(pedido: PedidoVisivel): boolean {
    return podeDesfazerDecisao(pedido.inicio, this.hoje());
  }

  lembrado(pendencia: PendenciaPonto): boolean {
    return this.lembretes().has(`${pendencia.vinculoId}:${pendencia.dia}`);
  }

  async lembrar(pendencia: PendenciaPonto): Promise<void> {
    if (this.ocupado() || this.lembrado(pendencia)) return;
    const chave = `${pendencia.vinculoId}:${pendencia.dia}`;
    this.ocupado.set(chave);
    try {
      await this.lembrarPendencia.executar(pendencia.vinculoId, pendencia.dia);
      this.lembretes.set(new Set([...this.lembretes(), chave]));
      this.mostrarAviso('Lembrete registrado.');
    } catch (falha) {
      this.mostrarAviso(
        mensagemDeFalha(
          falha,
          'Não deu para registrar o lembrete. Tente de novo.',
        ),
        true,
      );
    } finally {
      this.ocupado.set(null);
    }
  }

  private mostrarAviso(texto: string, erro = false): void {
    this.aviso.set(texto);
    this.avisoErro.set(erro);
    if (this.temporizadorAviso) clearTimeout(this.temporizadorAviso);
    this.temporizadorAviso = setTimeout(() => {
      this.aviso.set(null);
      this.avisoErro.set(false);
    }, 2400);
  }
}
