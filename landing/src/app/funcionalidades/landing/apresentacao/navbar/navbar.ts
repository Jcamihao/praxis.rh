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
  observarRedimensionamento,
  observarRolagem,
  observarSecaoAtiva,
  observarTeclaEsc,
  type Desinscrever,
} from './observadores-navbar';

interface Pilula {
  readonly x: number;
  readonly largura: number;
}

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
  private readonly anfitriao = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly botaoMenu =
    viewChild.required<ElementRef<HTMLButtonElement>>('botaoMenu');

  protected readonly links: readonly LinkSecao[] = [
    { id: 'como-funciona', rotulo: 'Como funciona' },
    { id: 'modulos', rotulo: 'Módulos' },
    { id: 'em-breve', rotulo: 'Em breve' },
    { id: 'seguranca', rotulo: 'Segurança' },
    { id: 'perguntas', rotulo: 'Perguntas' },
  ];
  protected readonly linkTesteGratis = inject(LINKS_FORMULARIOS).testeGratis;

  protected readonly menuAberto = signal(false);
  protected readonly rolou = signal(false);
  protected readonly secaoAtiva = signal<string | null>(null);
  protected readonly pilula = signal<Pilula | null>(null);
  protected readonly pilulaVisivel = signal(false);
  protected readonly pilulaDeslizando = signal(false);
  protected readonly trocas = signal(0);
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

  protected ativarSecao(id: string | null): void {
    if (id === this.secaoAtiva()) {
      return;
    }
    const veioDeSecao = this.secaoAtiva() !== null;
    this.secaoAtiva.set(id);
    this.pilulaVisivel.set(id !== null);
    if (id === null) {
      return;
    }
    this.pilulaDeslizando.set(veioDeSecao);
    this.trocas.update((n) => n + 1);
    this.posicionarPilula();
  }

  private posicionarPilula(): void {
    const id = this.secaoAtiva();
    if (id === null) {
      return;
    }
    const link = this.anfitriao.nativeElement.querySelector<HTMLElement>(
      `.nav-links a[href="#${id}"]`,
    );
    if (link) {
      this.pilula.set({ x: link.offsetLeft, largura: link.offsetWidth });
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
        (id) => this.ativarSecao(id),
      ),
      observarRedimensionamento(janela, () => {
        this.pilulaDeslizando.set(false);
        this.posicionarPilula();
      }),
      observarLarguraDesktop(janela, () => this.menuAberto.set(false)),
      observarTeclaEsc(this.documento, () => this.fecharMenuDevolvendoFoco()),
    ];
  }
}
