import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  output,
  signal,
} from '@angular/core';
import { AvisoErro } from '../../../../../compartilhado/aviso-erro/aviso-erro';
import { brParaIso } from '../../../../../compartilhado/data-br';
import { DialogoModal } from '../../../../../compartilhado/dialogo-modal/dialogo-modal';
import { validarEncerramento } from '../../../dominio/formularios/formulario-afastamento';
import type { AvisoModalDp } from '../../aviso-modal-dp';
import { CampoDataDp } from '../../campo-data-dp/campo-data-dp';

/** Modal "Encerrar afastamento": pede o último dia e entrega a data em AAAA-MM-DD. */
@Component({
  selector: 'prax-dialogo-encerrar-afastamento',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AvisoErro, CampoDataDp, DialogoModal],
  templateUrl: './dialogo-encerrar-afastamento.html',
  styleUrl: './dialogo-encerrar-afastamento.scss',
})
export class DialogoEncerrarAfastamento {
  readonly inicioIso = input.required<string>();
  readonly aviso = input<AvisoModalDp | null>(null);
  readonly salvando = input(false);
  readonly encerrar = output<string>();
  readonly fechar = output<void>();

  protected readonly fim = signal('');
  protected readonly erro = signal<string | undefined>(undefined);
  protected readonly podeSalvar = computed(
    () =>
      this.fim().length === 10 &&
      !this.salvando() &&
      !this.aviso()?.desconhecido,
  );

  protected confirmar(): void {
    const erros = validarEncerramento({ fim: this.fim() }, this.inicioIso());
    this.erro.set(erros.fim);
    const fimIso = brParaIso(this.fim());
    if (!erros.fim && fimIso) this.encerrar.emit(fimIso);
  }
}
