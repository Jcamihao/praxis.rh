import {
  DestroyRef,
  computed,
  inject,
  Injectable,
  signal,
} from '@angular/core';
import type { ErroApi } from '../../../../nucleo/http/erro-api';
import { mensagemDeErro } from '../../../../compartilhado/mensagem-erro';
import {
  ApagarLembreteUseCase,
  CarregarLembretesUseCase,
  ConcluirLembreteUseCase,
  CriarLembreteUseCase,
  ReabrirLembreteUseCase,
} from '../../aplicacao/lembretes.use-cases';
import {
  agruparLembretes,
  validarNovoLembrete,
  type Lembrete,
} from '../../dominio/lembrete';

/** Estado da tela Lembretes. A API é a fonte da verdade: depois de cada ação, recarrega a lista. */
@Injectable()
export class TelaLembretesService {
  private readonly carregar = inject(CarregarLembretesUseCase);
  private readonly criar = inject(CriarLembreteUseCase);
  private readonly concluir = inject(ConcluirLembreteUseCase);
  private readonly reabrir = inject(ReabrirLembreteUseCase);
  private readonly apagar = inject(ApagarLembreteUseCase);
  private temporizadorAviso: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      if (this.temporizadorAviso) clearTimeout(this.temporizadorAviso);
    });
  }

  readonly carregando = signal(true);
  readonly erro = signal<string | null>(null);
  readonly abertos = signal<Lembrete[]>([]);
  readonly concluidos = signal<Lembrete[]>([]);
  readonly aviso = signal<string | null>(null);
  readonly ocupado = signal<string | null>(null);
  readonly dialogoNovo = signal(false);
  readonly salvandoNovo = signal(false);
  readonly erroNovo = signal<string | null>(null);
  readonly paraApagar = signal<Lembrete | null>(null);
  readonly apagando = signal(false);
  readonly erroApagar = signal<string | null>(null);

  readonly grupos = computed(() =>
    agruparLembretes(this.abertos(), this.concluidos()),
  );
  readonly totalAbertos = computed(() => this.abertos().length);
  readonly secoes = computed(() => {
    const grupos = this.grupos();
    return [
      { chave: 'atrasados', titulo: 'Atrasados', itens: grupos.atrasados },
      { chave: 'hoje', titulo: 'Hoje', itens: grupos.hoje },
      { chave: 'proximos', titulo: 'Próximos', itens: grupos.proximos },
      { chave: 'concluidos', titulo: 'Concluídos', itens: grupos.concluidos },
    ];
  });

  /** Só os grupos com itens, na ordem da tela: a numeração 01, 02… segue o que aparece. */
  readonly secoesVisiveis = computed(() =>
    this.secoes().filter((secao) => secao.itens.length),
  );

  async atualizar(): Promise<void> {
    if (!this.abertos().length && !this.concluidos().length) {
      this.carregando.set(true);
    }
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

  abrirNovo(): void {
    this.erroNovo.set(null);
    this.dialogoNovo.set(true);
  }

  fecharNovo(): void {
    if (this.salvandoNovo()) return;
    this.dialogoNovo.set(false);
  }

  async salvarNovo(tituloDigitado: string, venceEm: string): Promise<void> {
    const titulo = tituloDigitado.trim();
    const problema = validarNovoLembrete(titulo, venceEm);
    if (problema) {
      this.erroNovo.set(problema);
      return;
    }
    this.salvandoNovo.set(true);
    this.erroNovo.set(null);
    try {
      await this.criar.executar({ titulo, venceEm });
      this.dialogoNovo.set(false);
      await this.atualizar();
      this.mostrarAviso('Lembrete criado.');
    } catch (falha) {
      this.erroNovo.set(
        mensagemDeErro(falha, 'Não deu para criar o lembrete. Tente de novo.'),
      );
    } finally {
      this.salvandoNovo.set(false);
    }
  }

  async alternarConclusao(item: Lembrete): Promise<void> {
    if (this.ocupado()) return;
    this.ocupado.set(item.id);
    try {
      if (item.situacao === 'ABERTO') {
        await this.concluir.executar(item.id);
        this.mostrarAviso('Lembrete concluído.');
      } else {
        await this.reabrir.executar(item.id);
        this.mostrarAviso('Lembrete reaberto.');
      }
      await this.atualizar();
    } catch (falha) {
      this.mostrarAviso(
        mensagemDeErro(falha, 'Não deu para mudar o lembrete. Tente de novo.'),
      );
    } finally {
      this.ocupado.set(null);
    }
  }

  pedirApagar(item: Lembrete): void {
    this.erroApagar.set(null);
    this.paraApagar.set(item);
  }

  cancelarApagar(): void {
    if (this.apagando()) return;
    this.paraApagar.set(null);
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
      this.mostrarAviso('Lembrete apagado.');
    } catch (falha) {
      this.erroApagar.set(textoDeFalhaApagar(falha));
    } finally {
      this.apagando.set(false);
    }
  }

  private mostrarAviso(texto: string): void {
    this.aviso.set(texto);
    if (this.temporizadorAviso) clearTimeout(this.temporizadorAviso);
    this.temporizadorAviso = setTimeout(() => this.aviso.set(null), 2400);
  }
}

/** 403 ao apagar lembrete de outro analista: a API manda a mensagem (CONTRATO-LEMBRETES). */
function textoDeFalhaApagar(falha: unknown): string {
  const erro = falha as Partial<ErroApi> | null;
  if (erro?.status === 403 && erro.mensagem) return erro.mensagem;
  return mensagemDeErro(
    falha,
    'Não deu para apagar o lembrete. Tente de novo.',
  );
}
