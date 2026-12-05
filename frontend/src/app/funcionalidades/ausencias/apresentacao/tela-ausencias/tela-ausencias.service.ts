import {
  computed,
  DestroyRef,
  inject,
  Injectable,
  signal,
} from '@angular/core';
import {
  mensagemDeErro,
  mensagemDeFalha,
} from '../../../../compartilhado/mensagem-erro';
import {
  CarregarAusenciasUseCase,
  type PainelAusencias,
} from '../../aplicacao/carregar-ausencias.use-case';
import { CarregarSaldoFeriasUseCase } from '../../aplicacao/carregar-saldo-ferias.use-case';
import { CriarPedidoAusenciaUseCase } from '../../aplicacao/criar-pedido-ausencia.use-case';
import { DecidirPedidoUseCase } from '../../aplicacao/decidir-pedido.use-case';
import {
  DIAS_JANELA,
  hojeSaoPaulo,
  inicioJanela,
  maioresSaldos,
  montarGantt,
  somarDias,
  type NovoPedido,
  type PedidoDto,
  type PeriodoSaldo,
} from '../../dominio/ausencias';

export type SituacaoPedido = 'PENDENTE' | 'ACEITO' | 'RECUSADO';
export type ItemPedido = PedidoDto & { status: SituacaoPedido };

type Decisao = { pedido: PedidoDto; status: 'ACEITO' | 'RECUSADO' };

/**
 * Estado da tela Ausências. A decisão de um pedido fica visível (Aceito/Recusado com Desfazer)
 * até a tela ser recarregada, como no design; o backend é a fonte da verdade.
 */
@Injectable()
export class TelaAusenciasService {
  private readonly carregar = inject(CarregarAusenciasUseCase);
  private readonly decidirPedido = inject(DecidirPedidoUseCase);
  private readonly criar = inject(CriarPedidoAusenciaUseCase);
  private readonly carregarSaldo = inject(CarregarSaldoFeriasUseCase);
  private ultimoSaldo = 0;
  private readonly destruir = inject(DestroyRef);
  private ultima = 0;
  private temporizadorAviso: ReturnType<typeof setTimeout> | null = null;

  readonly carregando = signal(true);
  readonly erro = signal<string | null>(null);
  readonly painel = signal<PainelAusencias | null>(null);
  readonly de = signal('');
  readonly hoje = signal('');
  readonly ocupado = signal<string | null>(null);
  readonly aviso = signal<string | null>(null);
  /** Aviso de falha de ação: fundo de erro (pastel rosa), não de sucesso. */
  readonly avisoErro = signal(false);
  /** Largura medida do trilho do gantt em px; undefined até a tela medir. */
  readonly larguraTrilho = signal<number | undefined>(undefined);
  readonly dialogoAberto = signal(false);
  readonly salvandoNovo = signal(false);
  readonly erroNovo = signal<string | null>(null);
  /** Falha sem texto do contrato (rede, 5xx): o diálogo mostra o aviso com Tentar de novo. */
  readonly falhaNovo = signal(false);
  /** Períodos de férias da pessoa escolhida no diálogo; null até chegar ou se a leitura falhar. */
  readonly periodosSaldo = signal<PeriodoSaldo[] | null>(null);
  readonly carregandoSaldo = signal(false);
  private readonly decisoes = signal<Map<string, Decisao>>(new Map());

  readonly pedidos = computed<ItemPedido[]>(() => {
    const base = this.painel()?.pedidos ?? [];
    const decisoes = this.decisoes();
    const pendentes: ItemPedido[] = base
      .filter((pedido) => !decisoes.has(pedido.id))
      .map((pedido) => ({ ...pedido, status: 'PENDENTE' }));
    const feitos: ItemPedido[] = [...decisoes.values()].map(
      ({ pedido, status }) => ({ ...pedido, status }),
    );
    return [...pendentes, ...feitos].sort((a, b) =>
      a.inicio.localeCompare(b.inicio),
    );
  });
  readonly pendentes = computed(
    () => this.pedidos().filter((p) => p.status === 'PENDENTE').length,
  );
  readonly linhas = computed(() => {
    const painel = this.painel();
    if (!painel) return [];
    return montarGantt(
      painel.calendario,
      this.de(),
      (id) => painel.nomes.get(id) ?? 'Pessoa',
      this.larguraTrilho(),
    );
  });
  readonly saldos = computed(() => maioresSaldos(this.painel()?.saldos ?? []));
  readonly pessoas = computed(() =>
    [...(this.painel()?.pessoas ?? [])].sort((a, b) =>
      a.nome.localeCompare(b.nome, 'pt-BR'),
    ),
  );
  readonly nomePessoa = (vinculoId: string): string =>
    this.painel()?.nomes.get(vinculoId) ?? 'Pessoa';

  constructor() {
    this.destruir.onDestroy(() => {
      if (this.temporizadorAviso) clearTimeout(this.temporizadorAviso);
    });
  }

  async atualizar(): Promise<void> {
    const requisicao = ++this.ultima;
    if (!this.painel()) this.carregando.set(true);
    this.erro.set(null);
    const hoje = hojeSaoPaulo(new Date());
    const de = inicioJanela(hoje);
    this.hoje.set(hoje);
    this.de.set(de);
    try {
      const painel = await this.carregar.executar(
        de,
        somarDias(de, DIAS_JANELA - 1),
      );
      if (requisicao === this.ultima) this.painel.set(painel);
    } catch (falha) {
      if (requisicao === this.ultima) {
        this.erro.set(
          mensagemDeErro(
            falha,
            'Não deu para carregar as ausências. Tente de novo.',
          ),
        );
      }
    } finally {
      if (requisicao === this.ultima) this.carregando.set(false);
    }
  }

  async decidir(
    pedido: ItemPedido,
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

  async desfazer(pedido: ItemPedido): Promise<void> {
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

  abrirDialogo(): void {
    this.erroNovo.set(null);
    this.falhaNovo.set(false);
    this.periodosSaldo.set(null);
    this.dialogoAberto.set(true);
  }

  fecharDialogo(): void {
    if (this.salvandoNovo()) return;
    this.dialogoAberto.set(false);
  }

  /** Lê os períodos de férias da pessoa escolhida; se falhar, o diálogo segue sem as regras e a API decide. */
  async escolherPessoa(vinculoId: string | null): Promise<void> {
    const leitura = ++this.ultimoSaldo;
    this.periodosSaldo.set(null);
    if (!vinculoId) {
      this.carregandoSaldo.set(false);
      return;
    }
    this.carregandoSaldo.set(true);
    try {
      const periodos = await this.carregarSaldo.executar(vinculoId);
      if (leitura === this.ultimoSaldo) this.periodosSaldo.set(periodos);
    } catch {
      if (leitura === this.ultimoSaldo) this.periodosSaldo.set(null);
    } finally {
      if (leitura === this.ultimoSaldo) this.carregandoSaldo.set(false);
    }
  }

  async criarPedido(novo: NovoPedido): Promise<void> {
    this.salvandoNovo.set(true);
    this.erroNovo.set(null);
    this.falhaNovo.set(false);
    try {
      await this.criar.executar(novo);
      this.dialogoAberto.set(false);
      await this.atualizar();
      this.mostrarAviso('Pedido criado.');
    } catch (falha) {
      const texto = mensagemDeFalha(falha, '');
      if (texto) this.erroNovo.set(texto);
      else this.falhaNovo.set(true);
    } finally {
      this.salvandoNovo.set(false);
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
