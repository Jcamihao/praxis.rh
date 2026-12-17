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
  CarregarPontoHojeUseCase,
  type PainelPontoHoje,
} from '../../aplicacao/carregar-ponto-hoje.use-case';
import { avisoAjusteTardio } from '../../dominio/folha-ponto';
import {
  DesfazerMarcacaoPontoUseCase,
  GravarMarcacaoPontoUseCase,
  LembrarPendenciaPontoUseCase,
} from '../../aplicacao/acoes-ponto.use-cases';
import {
  barraBanco,
  dataHojeExtenso,
  formatarSaldo,
  horaSaoPaulo,
  maiorAbsoluto,
  type Batidas,
  type BarraBanco,
  type PendenciaPonto,
} from '../../dominio/ponto';

export type StatusPendencia = 'PENDENTE' | 'LEMBRADO' | 'AJUSTADO';
export type ItemPendencia = PendenciaPonto & {
  status: StatusPendencia;
  nome: string;
};
export type LinhaBanco = {
  vinculoId: string;
  nome: string;
  texto: string;
  barra: BarraBanco;
};

const chave = (vinculoId: string, dia: string) => `${vinculoId}:${dia}`;

/**
 * Estado da tela Ponto. "Ajustado" fica visível (com Desfazer) até a tela recarregar, como no design;
 * o backend é a fonte da verdade e a pendência some da lista quando o dia tem marcação.
 */
@Injectable()
export class TelaPontoService {
  private readonly carregar = inject(CarregarPontoHojeUseCase);
  private readonly lembrar = inject(LembrarPendenciaPontoUseCase);
  private readonly gravar = inject(GravarMarcacaoPontoUseCase);
  private readonly desfazer = inject(DesfazerMarcacaoPontoUseCase);
  private ultima = 0;
  private temporizadorAviso: ReturnType<typeof setTimeout> | null = null;

  readonly carregando = signal(true);
  readonly erro = signal<string | null>(null);
  readonly painel = signal<PainelPontoHoje | null>(null);
  readonly subtitulo = signal('');
  readonly ocupado = signal<string | null>(null);
  readonly aviso = signal<string | null>(null);
  /** Aviso de falha de ação: fundo de erro (pastel rosa), não de sucesso. */
  readonly avisoErro = signal(false);
  readonly ajustePendente = signal<PendenciaPonto | null>(null);
  readonly salvandoAjuste = signal(false);
  readonly erroAjuste = signal<string | null>(null);
  /** Dia aguardando confirmação do Desfazer (o DELETE apaga o dia inteiro). */
  readonly desfazerPendente = signal<ItemPendencia | null>(null);
  private readonly ajustados = signal<Map<string, PendenciaPonto>>(new Map());

  readonly pendencias = computed<ItemPendencia[]>(() => {
    const painel = this.painel();
    if (!painel) return [];
    const ajustados = this.ajustados();
    const nome = (id: string) => painel.nomes.get(id) ?? 'Pessoa';
    const abertas = painel.pendencias
      .filter((p) => !ajustados.has(chave(p.vinculoId, p.dia)))
      .map((p): ItemPendencia => ({
        ...p,
        nome: nome(p.vinculoId),
        status: p.lembrado ? 'LEMBRADO' : 'PENDENTE',
      }));
    const feitos = [...ajustados.values()].map((p): ItemPendencia => ({
      ...p,
      nome: nome(p.vinculoId),
      status: 'AJUSTADO',
    }));
    return [...abertas, ...feitos];
  });

  readonly pendentesTotal = computed(
    () => this.pendencias().filter((p) => p.status !== 'AJUSTADO').length,
  );
  nomeDo(item: PendenciaPonto): string {
    return this.painel()?.nomes.get(item.vinculoId) ?? 'Pessoa';
  }

  readonly nomeAjuste = computed(() => {
    const pendencia = this.ajustePendente();
    const painel = this.painel();
    if (!pendencia || !painel) return '';
    return painel.nomes.get(pendencia.vinculoId) ?? 'Pessoa';
  });
  readonly equipe = computed(() =>
    formatarSaldo(this.painel()?.hoje.bancoEquipeMin ?? null),
  );
  readonly itensHoje = computed(() => {
    const painel = this.painel();
    if (!painel) return [];
    return painel.hoje.itens.map((item) => ({
      ...item,
      nome: painel.nomes.get(item.vinculoId) ?? 'Pessoa',
    }));
  });
  readonly banco = computed<LinhaBanco[]>(() => {
    const painel = this.painel();
    if (!painel) return [];
    const maior = maiorAbsoluto(painel.banco.itens.map((i) => i.saldoMin));
    return painel.banco.itens.map((item) => ({
      vinculoId: item.vinculoId,
      nome: painel.nomes.get(item.vinculoId) ?? 'Pessoa',
      texto: formatarSaldo(item.saldoMin),
      barra: barraBanco(item.saldoMin, maior),
    }));
  });

  constructor() {
    this.destruir.onDestroy(() => {
      if (this.temporizadorAviso) clearTimeout(this.temporizadorAviso);
    });
  }

  private readonly destruir = inject(DestroyRef);

  async atualizar(): Promise<void> {
    const requisicao = ++this.ultima;
    if (!this.painel()) this.carregando.set(true);
    this.erro.set(null);
    try {
      const painel = await this.carregar.executar();
      if (requisicao === this.ultima) {
        this.painel.set(painel);
        const agora = new Date();
        this.subtitulo.set(
          `${dataHojeExtenso(agora)} · atualizado às ${horaSaoPaulo(agora)}`,
        );
      }
    } catch (falha) {
      if (requisicao === this.ultima) {
        this.erro.set(
          mensagemDeErro(
            falha,
            'Não deu para carregar o ponto. Tente de novo.',
          ),
        );
      }
    } finally {
      if (requisicao === this.ultima) this.carregando.set(false);
    }
  }

  async lembrarPendencia(item: ItemPendencia): Promise<void> {
    if (this.ocupado() || item.status !== 'PENDENTE') return;
    this.ocupado.set(chave(item.vinculoId, item.dia));
    try {
      await this.lembrar.executar(item.vinculoId, item.dia);
      await this.atualizar();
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

  abrirAjuste(item: ItemPendencia): void {
    this.erroAjuste.set(null);
    this.ajustePendente.set({
      vinculoId: item.vinculoId,
      dia: item.dia,
      lembrado: item.lembrado,
    });
  }

  fecharAjuste(): void {
    if (this.salvandoAjuste()) return;
    this.ajustePendente.set(null);
  }

  async salvarAjuste(
    batidas: Batidas & { observacao?: string },
  ): Promise<void> {
    const pendencia = this.ajustePendente();
    if (!pendencia) return;
    this.salvandoAjuste.set(true);
    this.erroAjuste.set(null);
    try {
      const recibo = await this.gravar.executar(
        pendencia.vinculoId,
        pendencia.dia,
        batidas,
      );
      const ajustados = new Map(this.ajustados());
      ajustados.set(chave(pendencia.vinculoId, pendencia.dia), pendencia);
      this.ajustados.set(ajustados);
      this.ajustePendente.set(null);
      await this.atualizar();
      this.mostrarAviso(
        avisoAjusteTardio(recibo) ?? 'Registro ajustado.',
      );
    } catch (falha) {
      this.erroAjuste.set(
        mensagemDeFalha(falha, 'Não deu para salvar o ajuste. Tente de novo.'),
      );
    } finally {
      this.salvandoAjuste.set(false);
    }
  }

  pedirDesfazer(item: ItemPendencia): void {
    if (this.ocupado()) return;
    this.desfazerPendente.set(item);
  }

  cancelarDesfazer(): void {
    if (this.ocupado()) return;
    this.desfazerPendente.set(null);
  }

  async confirmarDesfazer(): Promise<void> {
    const item = this.desfazerPendente();
    if (!item) return;
    this.desfazerPendente.set(null);
    await this.desfazerAjuste(item);
  }

  async desfazerAjuste(item: ItemPendencia): Promise<void> {
    if (this.ocupado()) return;
    this.ocupado.set(chave(item.vinculoId, item.dia));
    try {
      const recibo = await this.desfazer.executar(item.vinculoId, item.dia);
      const ajustados = new Map(this.ajustados());
      ajustados.delete(chave(item.vinculoId, item.dia));
      this.ajustados.set(ajustados);
      await this.atualizar();
      this.mostrarAviso(avisoAjusteTardio(recibo) ?? 'Ajuste desfeito.');
    } catch (falha) {
      this.mostrarAviso(
        mensagemDeFalha(
          falha,
          'Não deu para desfazer o ajuste. Tente de novo.',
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
