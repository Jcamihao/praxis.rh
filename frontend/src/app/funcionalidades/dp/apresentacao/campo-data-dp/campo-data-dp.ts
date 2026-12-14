import {
  ChangeDetectionStrategy,
  Component,
  input,
  model,
} from '@angular/core';
import { mascararData } from '../../../../compartilhado/data-br';
import { CampoDp, idErroCampo } from '../campo-dp/campo-dp';

/** Campo de data dd/mm/aaaa com máscara (a conversão para AAAA-MM-DD é do domínio). */
@Component({
  selector: 'prax-campo-data-dp',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CampoDp],
  templateUrl: './campo-data-dp.html',
  styleUrl: './campo-data-dp.scss',
})
export class CampoDataDp {
  readonly idCampo = input.required<string>();
  readonly rotulo = input.required<string>();
  readonly opcional = input(false);
  readonly ajuda = input('');
  readonly erro = input<string | undefined>(undefined);
  readonly valor = model('');

  protected descritoPor(): string | null {
    return this.erro() ? idErroCampo(this.idCampo()) : null;
  }

  protected digitar(evento: Event): void {
    const campo = evento.target as HTMLInputElement;
    const mascarado = mascararData(campo.value);
    campo.value = mascarado;
    this.valor.set(mascarado);
  }
}
