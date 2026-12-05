import {
  ChangeDetectionStrategy,
  Component,
  input,
  output,
  signal,
} from '@angular/core';
import { DialogoModal } from '../../../../../compartilhado/dialogo-modal/dialogo-modal';
import { TAMANHO_TITULO_MAX } from '../../../dominio/lembrete';
import { AvisoErro } from '../../../../../compartilhado/aviso-erro/aviso-erro';

/** Formulário do lembrete novo: texto e data. A validação fica no service (domínio). */
@Component({
  selector: 'prax-dialogo-novo-lembrete',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AvisoErro, DialogoModal],
  templateUrl: './dialogo-novo-lembrete.html',
  styleUrl: './dialogo-novo-lembrete.scss',
})
export class DialogoNovoLembrete {
  readonly hoje = input.required<string>();
  readonly ocupado = input(false);
  readonly erro = input<string | null>(null);
  readonly salvar = output<{ titulo: string; venceEm: string }>();
  readonly fechar = output<void>();

  protected readonly tamanhoMaximo = TAMANHO_TITULO_MAX;
  protected readonly titulo = signal('');
  protected readonly venceEm = signal<string | null>(null);

  protected valorDe(evento: Event): string {
    return (evento.target as HTMLInputElement).value;
  }

  protected enviar(evento: Event): void {
    evento.preventDefault();
    if (this.ocupado()) return;
    this.salvar.emit({
      titulo: this.titulo(),
      venceEm: this.venceEm() ?? this.hoje(),
    });
  }
}
