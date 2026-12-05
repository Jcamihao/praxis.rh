import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { Icone } from '../../../../../compartilhado/icone/icone';
import {
  mascararData,
  TAMANHO_TITULO_MAX,
  type ErrosLembrete,
} from '../../../dominio/lembrete';

/** Painel "Novo lembrete" no topo da lista (design Rodada 3): texto e data. A validação fica no service. */
@Component({
  selector: 'prax-painel-novo-lembrete',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icone],
  templateUrl: './painel-novo-lembrete.html',
  styleUrl: './painel-novo-lembrete.scss',
})
export class PainelNovoLembrete {
  readonly ocupado = input(false);
  readonly erros = input<ErrosLembrete>({});
  readonly erroApi = input<string | null>(null);
  readonly salvar = output<{ titulo: string; data: string }>();
  readonly cancelar = output<void>();

  protected readonly tamanhoMaximo = TAMANHO_TITULO_MAX;
  protected readonly titulo = signal('');
  protected readonly data = signal('');

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  constructor() {
    afterNextRender(() =>
      this.host.nativeElement.querySelector<HTMLInputElement>('input')?.focus(),
    );
  }

  protected valorDe(evento: Event): string {
    return (evento.target as HTMLInputElement).value;
  }

  protected digitarData(evento: Event): void {
    const campo = evento.target as HTMLInputElement;
    const texto = mascararData(campo.value);
    campo.value = texto;
    this.data.set(texto);
  }

  protected enviar(evento: Event): void {
    evento.preventDefault();
    if (this.ocupado()) return;
    this.salvar.emit({ titulo: this.titulo(), data: this.data() });
  }
}
