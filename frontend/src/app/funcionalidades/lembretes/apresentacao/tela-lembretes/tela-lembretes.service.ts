import {
  DestroyRef,
  computed,
  inject,
  Injectable,
  signal,
} from '@angular/core';
import type { ErroApi } from '../../../../nucleo/http/erro-api';
import { mensagemDeErro } from '../../../../compartilhado/mensagem-erro';
import { traduzirMensagemServidor } from '../../../../compartilhado/mensagem-servidor';
import { hojeIsoSaoPaulo } from '../../../../compartilhado/dominio/data-sao-paulo';
import {
  ApagarLembreteUseCase,
  CarregarLembretesUseCase,
  ConcluirLembreteUseCase,
  CriarLembreteUseCase,
  EditarLembreteUseCase,
  ReabrirLembreteUseCase,
} from '../../aplicacao/lembretes.use-cases';
import {
  agruparLembretes,
  brParaIso,
  dataPorExtenso,
  isoParaBr,
  resumoAtrasados,
  resumoConcluidos,
  validarLembrete,
  type ErrosLembrete,
  type Lembrete,
} from '../../dominio/lembrete';

export type Secao = {
  chave: 'atrasados' | 'hoje' | 'proximos' | 'concluidos';
  numero: string;
  titulo: string;
  resumo: string;
  itens: Lembrete[];
  /** Itens mostrados: os concluídos ficam recolhidos até pedir. */
  visiveis: Lembrete[];
  vazio: string;
};

export type Toast = { texto: string; desfazer: (() => void) | null };

/** Estado da tela Lembretes. A API é a fonte da verdade: depois de cada ação, recarrega a lista. */
@Injectable()
export class TelaLembretesService {
  private readonly carregar = inject(CarregarLembretesUseCase);
  private readonly criar = inject(CriarLembreteUseCase);
  private readonly editarUseCase = inject(EditarLembreteUseCase);
  private readonly concluir = inject(ConcluirLembreteUseCase);
  private readonly reabrir = inject(ReabrirLembreteUseCase);
  private readonly apagar = inject(ApagarLembreteUseCase);
  private temporizadorAviso: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      if (this.temporizadorAviso) clearTimeout(this.temporizadorAviso);
    });
  }

  readonly hoje = hojeIsoSaoPaulo();
  readonly carregando = signal(true);
  readonly erro = signal<string | null>(null);
  readonly abertos = signal<Lembrete[]>([]);
  readonly concluidos = signal<Lembrete[]>([]);
  readonly toast = signal<Toast | null>(null);
  /** Falha ao concluir, reabrir ou editar: fica na tela até a próxima ação. */
  readonly erroAcao = signal<string | null>(null);
  readonly ocupado = signal<string | null>(null);
  readonly mostrarConcluidos = signal(false);

  readonly criando = signal(false);
  readonly salvandoNovo = signal(false);
  readonly errosNovo = signal<ErrosLembrete>({});
  readonly erroNovoApi = signal<string | null>(null);

  readonly editandoId = signal<string | null>(null);
  readonly salvandoEdicao = signal(false);
  readonly errosEdicao = signal<ErrosLembrete>({});

  readonly paraApagar = signal<Lembrete | null>(null);
  readonly apagando = signal(false);
  readonly erroApagar = signal<string | null>(null);
  readonly negadoApagar = signal(false);

  readonly grupos = computed(() =>
    agruparLembretes(this.abertos(), this.concluidos()),
  );
  readonly totalAbertos = computed(() => this.abertos().length);
  readonly vazio = computed(
    () => !this.abertos().length && !this.concluidos().length,
  );

  /** As quatro seções do design, sempre na mesma ordem e com a mesma numeração. */
  readonly secoes = computed<Secao[]>(() => {
    const g = this.grupos();
    return [
      {
        chave: 'atrasados',
        numero: '01',
        titulo: 'Atrasados',
        resumo: resumoAtrasados(g.atrasados.length),
        itens: g.atrasados,
        visiveis: g.atrasados,
        vazio: 'Nada atrasado.',
      },
      {
        chave: 'hoje',
        numero: '02',
        titulo: 'Hoje',
        resumo: dataPorExtenso(this.hoje),
        itens: g.hoje,
        visiveis: g.hoje,
        vazio: 'Nada para hoje.',
      },
      {
        chave: 'proximos',
        numero: '03',
        titulo: 'Próximos',
        resumo: 'Dos mais perto para os mais longe.',
        itens: g.proximos,
        visiveis: g.proximos,
        vazio: 'Nada marcado para os próximos dias.',
      },
      {
        chave: 'concluidos',
        numero: '04',
        titulo: 'Concluídos',
        resumo: resumoConcluidos(g.concluidos.length),
        itens: g.concluidos,
        visiveis: this.mostrarConcluidos() ? g.concluidos : [],
        vazio: 'Nenhum concluído ainda.',
      },
    ];
  });

  async atualizar(): Promise<void> {
    if (this.vazio()) this.carregando.set(true);
    this.erro.set(null);
    try {
      const { abertos, concluidos } = await this.carregar.executar();
      this.abertos.set(abertos);
      this.concluidos.set(concluidos);
    } catch (falha) {
      this.erro.set(
        mensagemDeErro(
          falha,
          'Não deu para carregar os lembretes. Tente de novo.',
        ),
      );
    } finally {
      this.carregando.set(false);
    }
  }

  alternarConcluidos(): void {
    this.mostrarConcluidos.update((aberto) => !aberto);
  }

  // Criar

  abrirNovo(): void {
    this.errosNovo.set({});
    this.erroNovoApi.set(null);
    this.criando.set(true);
  }

  cancelarNovo(): void {
    if (this.salvandoNovo()) return;
    this.criando.set(false);
  }

  async salvarNovo(tituloDigitado: string, dataBr: string): Promise<void> {
    const titulo = tituloDigitado.trim();
    const erros = validarLembrete(titulo, dataBr);
    this.errosNovo.set(erros);
    const venceEm = brParaIso(dataBr);
    if (erros.titulo || erros.data || !venceEm) return;
    this.salvandoNovo.set(true);
    this.erroNovoApi.set(null);
    try {
      await this.criar.executar({ titulo, venceEm });
      this.criando.set(false);
      await this.atualizar();
      this.mostrarToast('Lembrete criado.');
    } catch (falha) {
      this.erroNovoApi.set(
        mensagemDeErro(falha, 'Não deu para criar o lembrete. Tente de novo.'),
      );
    } finally {
      this.salvandoNovo.set(false);
    }
  }

  // Editar na própria linha

  iniciarEdicao(item: Lembrete): void {
    this.errosEdicao.set({});
    this.erroAcao.set(null);
    this.editandoId.set(item.id);
  }

  cancelarEdicao(): void {
    if (this.salvandoEdicao()) return;
    this.editandoId.set(null);
  }

  dataParaEdicao(item: Lembrete): string {
    return isoParaBr(item.venceEm);
  }

  async salvarEdicao(
    item: Lembrete,
    tituloDigitado: string,
    dataBr: string,
  ): Promise<void> {
    const titulo = tituloDigitado.trim();
    const erros = validarLembrete(titulo, dataBr);
    this.errosEdicao.set(erros);
    const venceEm = brParaIso(dataBr);
    if (erros.titulo || erros.data || !venceEm) return;
    this.salvandoEdicao.set(true);
    try {
      await this.editarUseCase.executar(item.id, { titulo, venceEm });
      this.editandoId.set(null);
      await this.atualizar();
      this.mostrarToast('Lembrete salvo.');
    } catch (falha) {
      this.errosEdicao.set({
        data: mensagemDeErro(
          falha,
          'Não deu para salvar o lembrete. Tente de novo.',
        ),
      });
    } finally {
      this.salvandoEdicao.set(false);
    }
  }

  // Concluir e reabrir

  async alternarConclusao(item: Lembrete): Promise<void> {
    if (this.ocupado()) return;
    this.ocupado.set(item.id);
    this.erroAcao.set(null);
    try {
      if (item.situacao === 'ABERTO') {
        await this.concluir.executar(item.id);
        await this.atualizar();
        this.mostrarToast(
          'Lembrete concluído.',
          () => void this.desfazerConclusao(item.id),
        );
      } else {
        await this.reabrir.executar(item.id);
        await this.atualizar();
        this.mostrarToast('Lembrete reaberto.');
      }
    } catch (falha) {
      this.erroAcao.set(
        mensagemDeErro(falha, 'Não deu para mudar o lembrete. Tente de novo.'),
      );
    } finally {
      this.ocupado.set(null);
    }
  }

  private async desfazerConclusao(id: string): Promise<void> {
    this.toast.set(null);
    try {
      await this.reabrir.executar(id);
      await this.atualizar();
    } catch (falha) {
      this.erroAcao.set(
        mensagemDeErro(falha, 'Não deu para desfazer. Tente de novo.'),
      );
    }
  }

  // Apagar

  /** 409 "veio de uma sugestao": o diálogo troca o Apagar pelo Concluir. */
  readonly apagarVirouConcluir = signal(false);

  pedirApagar(item: Lembrete): void {
    this.erroApagar.set(null);
    this.negadoApagar.set(false);
    this.apagarVirouConcluir.set(false);
    this.paraApagar.set(item);
  }

  cancelarApagar(): void {
    if (this.apagando()) return;
    this.paraApagar.set(null);
    this.negadoApagar.set(false);
    this.apagarVirouConcluir.set(false);
  }

  async confirmarApagar(): Promise<void> {
    const item = this.paraApagar();
    if (!item) return;
    this.apagando.set(true);
    this.erroApagar.set(null);
    try {
      await this.apagar.executar(item.id);
      this.paraApagar.set(null);
      await this.atualizar();
      this.mostrarToast('Lembrete apagado.');
    } catch (falha) {
      const erro = falha as Partial<ErroApi> | null;
      if (erro?.status === 403) {
        this.negadoApagar.set(true);
      } else if (erro?.status === 409) {
        this.apagarVirouConcluir.set(true);
        this.erroApagar.set(
          (erro.mensagem && traduzirMensagemServidor(erro.mensagem)?.frase) ||
            'Não deu para apagar o lembrete. Tente de novo.',
        );
      } else {
        this.erroApagar.set(
          mensagemDeErro(
            falha,
            'Não deu para apagar o lembrete. Tente de novo.',
          ),
        );
      }
    } finally {
      this.apagando.set(false);
    }
  }

  /** Saída do aviso de 403: se não serve mais, conclui em vez de apagar. */
  async concluirDoAviso(): Promise<void> {
    const item = this.paraApagar();
    if (!item) return;
    this.apagando.set(true);
    try {
      await this.concluir.executar(item.id);
      this.paraApagar.set(null);
      this.negadoApagar.set(false);
      await this.atualizar();
      this.mostrarToast('Lembrete concluído.');
    } catch (falha) {
      this.negadoApagar.set(false);
      this.erroApagar.set(
        mensagemDeErro(falha, 'Não deu para mudar o lembrete. Tente de novo.'),
      );
    } finally {
      this.apagando.set(false);
    }
  }

  fecharToast(): void {
    this.toast.set(null);
  }

  private mostrarToast(
    texto: string,
    desfazer: (() => void) | null = null,
  ): void {
    this.toast.set({ texto, desfazer });
    if (this.temporizadorAviso) clearTimeout(this.temporizadorAviso);
    this.temporizadorAviso = setTimeout(() => this.toast.set(null), 3600);
  }
}
