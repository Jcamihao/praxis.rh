import {
  ChangeDetectionStrategy,
  Component,
  input,
  output,
} from '@angular/core';
import { Icone } from '../../../../../compartilhado/icone/icone';

/** Campo "Novo documento" com sugestões dos tipos padrão, Adicionar e a contagem "N de 20". */
@Component({
  selector: 'prax-novo-documento',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icone],
  templateUrl: './novo-documento.html',
  styleUrl: './novo-documento.scss',
})
export class NovoDocumento {
  readonly valor = input('');
  readonly total = input.required<number>();
  readonly limite = input.required<number>();
  readonly sugestoes = input<readonly string[]>([]);
  readonly digitou = output<string>();
  readonly adicionar = output<void>();

  protected aoDigitar(evento: Event): void {
    this.digitou.emit((evento.target as HTMLInputElement).value);
  }

  protected aoEnviar(evento: Event): void {
    evento.preventDefault();
    this.adicionar.emit();
  }
}
