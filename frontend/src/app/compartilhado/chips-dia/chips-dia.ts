import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import { isoParaBr } from '../data-br';

/** Chips só de leitura com dias `dd/mm` (até 31). Sem botão de remover; a lista tem rótulo para leitor de tela. */
@Component({
  selector: 'prax-chips-dia',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './chips-dia.html',
  styleUrl: './chips-dia.scss',
})
export class ChipsDia {
  /** Datas ISO `AAAA-MM-DD`. */
  readonly dias = input.required<readonly string[]>();
  readonly rotulo = input.required<string>();

  protected readonly diasFormatados = computed(() =>
    this.dias().map((iso) => isoParaBr(iso).slice(0, 5)),
  );
}
