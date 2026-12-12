import { DOCUMENT } from '@angular/common';
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  signal,
  viewChild,
  ViewEncapsulation,
} from '@angular/core';
import { LINKS_FORMULARIOS } from '../../../../nucleo/formularios/token-links-formularios';
import {
  observarLarguraDesktop,
  observarRolagem,
  observarSecaoAtiva,
  observarTeclaEsc,
  type Desinscrever,
} from './observadores-navbar';

interface LinkSecao {
  readonly id: string;
  readonly rotulo: string;
}

@Component({
  selector: 'header[prax-navbar]',
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  templateUrl: './navbar.html',
  styleUrl: './navbar.scss',
  host: {
    class: 'nav inverse',
    id: 'topo-nav',
    '[class.is-scrolled]': 'rolou()',
  },
})
export class Navbar {
  private readonly documento = inject(DOCUMENT);
  private readonly botaoMenu =
    viewChild.required<ElementRef<HTMLButtonElement>>('botaoMenu');

  protected readonly links: readonly LinkSecao[] = [
    { id: 'como-funciona', rotulo: 'Como funciona' },
    { id: 'modulos', rotulo: 'Módulos' },
    { id: 'em-breve', rotulo: 'Em breve' },
    { id: 'seguranca', rotulo: 'Segurança' },
    { id: 'perguntas', rotulo: 'Perguntas' },
  ];
  protected readonly linkDemonstracao = inject(LINKS_FORMULARIOS).demonstracao;

  protected readonly menuAberto = signal(false);
  protected readonly rolou = signal(false);
  protected readonly secaoAtiva = signal<string | null>(null);
  protected readonly rotuloMenu = computed(() =>
    this.menuAberto() ? 'Fechar menu' : 'Abrir menu',
  );

  constructor() {
    const destruir = inject(DestroyRef);
    afterNextRender(() => {
      const desinscrever = this.observarNavegador();
      destruir.onDestroy(() => desinscrever.forEach((cancelar) => cancelar()));
    });
  }

  protected alternarMenu(): void {
    this.menuAberto.update((aberto) => !aberto);
  }

  protected aoClicarNoMenu(evento: Event): void {
    if ((evento.target as Element).closest('a')) {
      this.menuAberto.set(false);
    }
  }

  private fecharMenuDevolvendoFoco(): void {
    if (!this.menuAberto()) {
      return;
    }
    this.menuAberto.set(false);
    this.botaoMenu().nativeElement.focus();
  }

  private observarNavegador(): Desinscrever[] {
    const janela = this.documento.defaultView;
    if (!janela) {
      return [];
    }
    return [
      observarRolagem(janela, (rolou) => this.rolou.set(rolou)),
      observarSecaoAtiva(
        this.documento,
        this.links.map((link) => link.id),
        (id) => this.secaoAtiva.set(id),
      ),
      observarLarguraDesktop(janela, () => this.menuAberto.set(false)),
      observarTeclaEsc(this.documento, () => this.fecharMenuDevolvendoFoco()),
    ];
  }
}
