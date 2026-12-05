import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  output,
  signal,
} from '@angular/core';
import { AvisoErro } from '../../../../../compartilhado/aviso-erro/aviso-erro';
import { DialogoModal } from '../../../../../compartilhado/dialogo-modal/dialogo-modal';
import { DicaSensivel } from '../../../../../compartilhado/dica-sensivel/dica-sensivel';
import { Icone } from '../../../../../compartilhado/icone/icone';
import {
  diaMes,
  diaPorExtenso,
  errosBatidas,
  mascararHora,
  semanaAbreviada,
  type ErrosBatidas,
} from '../../../dominio/mes-ponto';
import type { Batidas } from '../../../dominio/ponto';

type CampoBatida = 'entrada' | 'saidaIntervalo' | 'retorno' | 'saida';

/** Ajuste das quatro batidas de um dia sem registro (Dialog "Ajustar 11/11" do design). */
@Component({
  selector: 'prax-dialogo-ajustar-batidas',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AvisoErro, DialogoModal, DicaSensivel, Icone],
  templateUrl: './dialogo-ajustar-batidas.html',
  styleUrl: './dialogo-ajustar-batidas.scss',
})
export class DialogoAjustarBatidas {
  /** Dia AAAA-MM-DD. */
  readonly dia = input.required<string>();
  readonly ocupado = input(false);
  readonly erro = input<string | null>(null);
  readonly salvar = output<Batidas & { observacao?: string }>();
  readonly fechar = output<void>();

  protected readonly campos: { campo: CampoBatida; rotulo: string }[] = [
    { campo: 'entrada', rotulo: 'Entrada' },
    { campo: 'saidaIntervalo', rotulo: 'Saída p/ intervalo' },
    { campo: 'retorno', rotulo: 'Retorno' },
    { campo: 'saida', rotulo: 'Saída' },
  ];
  protected readonly valores = signal<Record<CampoBatida, string>>({
    entrada: '',
    saidaIntervalo: '',
    retorno: '',
    saida: '',
  });
  protected readonly observacao = signal('');
  protected readonly erros = signal<ErrosBatidas>({});

  protected readonly titulo = computed(() => `Ajustar ${diaMes(this.dia())}`);
  protected readonly subtitulo = computed(
    () =>
      `${semanaAbreviada(this.dia())}, ${diaPorExtenso(this.dia())}. Dia útil sem nenhuma batida.`,
  );

  protected digitar(campo: CampoBatida, evento: Event): void {
    const caixa = evento.target as HTMLInputElement;
    const texto = mascararHora(caixa.value);
    caixa.value = texto;
    this.valores.update((v) => ({ ...v, [campo]: texto }));
    this.erros.set({});
  }

  protected confirmar(): void {
    if (this.ocupado()) return;
    const v = this.valores();
    const erros = errosBatidas(v);
    this.erros.set(erros);
    if (Object.keys(erros).length) return;
    const texto = this.observacao().trim();
    this.salvar.emit({
      entrada: v.entrada,
      saidaIntervalo: v.saidaIntervalo,
      retornoIntervalo: v.retorno,
      saida: v.saida,
      ...(texto ? { observacao: texto } : {}),
    });
  }
}
