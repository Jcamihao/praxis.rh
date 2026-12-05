import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  output,
  signal,
} from '@angular/core';
import { DialogoModal } from '../../../../../compartilhado/dialogo-modal/dialogo-modal';
import { formatarDataIso } from '../../../../../compartilhado/data-iso';
import { validarBatidas, type Batidas } from '../../../dominio/ponto';
import { AvisoErro } from '../../../../../compartilhado/aviso-erro/aviso-erro';

/** Ajuste de um dia: quatro batidas (entrada obrigatória). Valida a ordem; a API confere de novo. */
@Component({
  selector: 'prax-dialogo-ajuste-marcacao',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AvisoErro, DialogoModal],
  templateUrl: './dialogo-ajuste-marcacao.html',
  styleUrl: './dialogo-ajuste-marcacao.scss',
})
export class DialogoAjusteMarcacao {
  readonly nomePessoa = input.required<string>();
  readonly dia = input.required<string>();
  readonly ocupado = input(false);
  readonly erro = input<string | null>(null);
  readonly salvar = output<Batidas & { observacao?: string }>();
  readonly fechar = output<void>();

  protected readonly entrada = signal('');
  protected readonly saidaIntervalo = signal('');
  protected readonly retornoIntervalo = signal('');
  protected readonly saida = signal('');
  protected readonly observacao = signal('');
  protected readonly tentou = signal(false);
  protected readonly data = computed(() => formatarDataIso(this.dia()));

  protected readonly problema = computed(() => validarBatidas(this.batidas()));

  private batidas(): Batidas {
    return {
      entrada: this.entrada(),
      saidaIntervalo: this.saidaIntervalo() || null,
      retornoIntervalo: this.retornoIntervalo() || null,
      saida: this.saida() || null,
    };
  }

  protected enviar(): void {
    this.tentou.set(true);
    if (this.problema() || this.ocupado()) return;
    const texto = this.observacao().trim();
    this.salvar.emit({
      ...this.batidas(),
      ...(texto ? { observacao: texto } : {}),
    });
  }
}
