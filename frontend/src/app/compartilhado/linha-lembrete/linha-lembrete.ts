import {
  ChangeDetectionStrategy,
  Component,
  effect,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { Icone } from '../icone/icone';

export type TomLinhaLembrete = 'atrasado' | 'hoje' | 'proximo' | 'concluido';

/**
 * Linha de lembrete (ReminderRow do kit): caixa de concluir de 44 px, título, etiqueta de data,
 * editar e apagar. Em edição, troca título e data por campos na própria linha.
 * Não valida nem chama API: quem usa recebe os eventos.
 */
@Component({
  selector: 'prax-linha-lembrete',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icone],
  host: { role: 'listitem' },
  templateUrl: './linha-lembrete.html',
  styleUrl: './linha-lembrete.scss',
})
export class LinhaLembrete {
  readonly titulo = input.required<string>();
  readonly rotuloData = input.required<string>();
  readonly tom = input<TomLinhaLembrete>('proximo');
  readonly concluido = input(false);
  /** Opcionais: o backend ainda não devolve o nome da pessoa da admissão nem quem criou o lembrete. */
  readonly admissaoNome = input<string | null>(null);
  readonly criadoPor = input<string | null>(null);
  readonly ocupado = input(false);
  readonly editando = input(false);
  readonly salvando = input(false);
  /** Texto e data (dd/mm/aaaa) que a edição mostra ao abrir. */
  readonly dataInicial = input('');
  readonly erroTitulo = input<string | null>(null);
  readonly erroData = input<string | null>(null);
  readonly tamanhoMaximo = input(120);
  /** Máscara da data, injetada para o componente não conhecer o domínio. */
  readonly mascara = input<(valor: string) => string>((valor) => valor);

  readonly alternar = output<void>();
  readonly abrirAdmissao = output<void>();
  readonly editar = output<void>();
  readonly apagar = output<void>();
  readonly cancelar = output<void>();
  readonly salvar = output<{ titulo: string; data: string }>();

  protected readonly rascunhoTitulo = signal('');
  protected readonly rascunhoData = signal('');

  constructor() {
    effect(() => {
      if (!this.editando()) return;
      untracked(() => {
        this.rascunhoTitulo.set(this.titulo());
        this.rascunhoData.set(this.dataInicial());
      });
    });
  }

  protected valorDe(evento: Event): string {
    return (evento.target as HTMLInputElement).value;
  }

  protected digitarData(evento: Event): void {
    const campo = evento.target as HTMLInputElement;
    const texto = this.mascara()(campo.value);
    campo.value = texto;
    this.rascunhoData.set(texto);
  }

  protected enviar(evento: Event): void {
    evento.preventDefault();
    if (this.salvando()) return;
    this.salvar.emit({
      titulo: this.rascunhoTitulo(),
      data: this.rascunhoData(),
    });
  }
}
