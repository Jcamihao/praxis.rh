import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { Icone } from '../../../../compartilhado/icone/icone';
import { RotuloSaude } from '../rotulo-saude/rotulo-saude';

/** Id do aviso de erro de um campo, para o aria-describedby do controle. */
export function idErroCampo(idCampo: string): string {
  return idCampo + '-erro';
}

/** Moldura de campo de formulário: rótulo, (opcional), "Dado de saúde", contador, ajuda e erro. O controle vai projetado. */
@Component({
  selector: 'prax-campo-dp',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icone, RotuloSaude],
  templateUrl: './campo-dp.html',
  styleUrl: './campo-dp.scss',
})
export class CampoDp {
  readonly idCampo = input.required<string>();
  readonly rotulo = input.required<string>();
  readonly opcional = input(false);
  readonly saude = input(false);
  readonly tamanho = input(0);
  readonly limite = input(0);
  readonly ajuda = input('');
  readonly erro = input<string | undefined>(undefined);

  protected idErro(): string {
    return idErroCampo(this.idCampo());
  }
}
