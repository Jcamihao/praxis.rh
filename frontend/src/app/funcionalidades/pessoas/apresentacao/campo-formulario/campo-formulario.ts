import {
  ChangeDetectionStrategy,
  Component,
  input,
  output,
} from '@angular/core';
import { Icone } from '../../../../compartilhado/icone/icone';

export type OpcaoCampo = { valor: string; rotulo: string };

/**
 * Campo de formulário do design (TextField e Select do kit): rótulo em negrito com "(opcional)" e
 * contador à direita, caixa de 52 px, mensagem de erro com ícone. Com `mascara`, o texto digitado
 * já volta mascarado para a caixa.
 */
@Component({
  selector: 'prax-campo-formulario',
  imports: [Icone],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './campo-formulario.html',
  styleUrl: './campo-formulario.scss',
})
export class CampoFormulario {
  /** Não se chama `id`: o atributo estático ficaria também no elemento hospedeiro e duplicaria o id. */
  readonly idCampo = input.required<string>();
  readonly rotulo = input.required<string>();
  readonly tipo = input<'texto' | 'select'>('texto');
  readonly valor = input('');
  readonly opcional = input(false);
  /** Dado que o backend ainda não guarda: a caixa aparece como no design, mas não aceita digitação. */
  readonly desabilitado = input(false);
  readonly contador = input('');
  readonly placeholder = input('');
  readonly modo = input('text');
  readonly tamanhoMaximo = input<number | null>(null);
  readonly opcoes = input<OpcaoCampo[]>([]);
  readonly erro = input<string | null>(null);
  readonly mascara = input<((valor: string) => string) | null>(null);
  readonly alterou = output<string>();

  protected aoDigitar(evento: Event): void {
    const caixa = evento.target as HTMLInputElement;
    const mascarar = this.mascara();
    const valor = mascarar ? mascarar(caixa.value) : caixa.value;
    if (valor !== caixa.value) caixa.value = valor;
    this.alterou.emit(valor);
  }

  protected aoEscolher(evento: Event): void {
    this.alterou.emit((evento.target as HTMLSelectElement).value);
  }
}
