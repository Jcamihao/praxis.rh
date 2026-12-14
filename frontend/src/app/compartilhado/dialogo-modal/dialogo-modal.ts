import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  inject,
  input,
  output,
} from '@angular/core';
import { Icone } from '../icone/icone';

const ALVOS_DE_FOCO =
  'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Casca de diálogo modal (TELAS-R1 e design Painel): fundo escuro, foco vai
 * para o primeiro botão ao abrir e fica preso no diálogo (Tab e Shift+Tab dão a volta),
 * Esc e o botão Fechar avisam quem usa. Ao sair, o foco volta a quem abriu.
 */
@Component({
  selector: 'prax-dialogo-modal',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icone],
  host: {
    '(document:keydown.escape)': 'pedirFechar()',
    '(keydown.tab)': 'prenderFoco($event)',
    '(keydown.shift.tab)': 'prenderFoco($event)',
    '[style.--largura-janela]': 'largura()',
  },
  templateUrl: './dialogo-modal.html',
  styleUrl: './dialogo-modal.scss',
})
export class DialogoModal {
  readonly titulo = input.required<string>();
  readonly fechar = output<void>();
  /** Largura da janela no desktop (o Dialog do kit usa 540 px; Novo pedido usa 620 px). */
  readonly largura = input('min(600px, calc(100% - 32px))');
  /** Enquanto true, Esc, o X e o fundo não fecham (ex.: assinatura em andamento). */
  readonly bloqueado = input(false);
  protected readonly idTitulo = 'titulo-dialogo';

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  constructor() {
    const quemAbriu = document.activeElement as HTMLElement | null;
    afterNextRender(() =>
      this.host.nativeElement.querySelector<HTMLElement>('button')?.focus(),
    );
    inject(DestroyRef).onDestroy(() => quemAbriu?.focus?.());
  }

  protected pedirFechar(): void {
    if (!this.bloqueado()) this.fechar.emit();
  }

  protected prenderFoco(evento: Event): void {
    const alvos = Array.from(
      this.host.nativeElement.querySelectorAll<HTMLElement>(ALVOS_DE_FOCO),
    );
    const primeiro = alvos[0];
    const ultimo = alvos[alvos.length - 1];
    if (!primeiro || !ultimo) return;
    const ativo = document.activeElement;
    const voltando = (evento as KeyboardEvent).shiftKey;
    if (!this.host.nativeElement.contains(ativo)) {
      evento.preventDefault();
      primeiro.focus();
    } else if (voltando && ativo === primeiro) {
      evento.preventDefault();
      ultimo.focus();
    } else if (!voltando && ativo === ultimo) {
      evento.preventDefault();
      primeiro.focus();
    }
  }
}
