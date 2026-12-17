import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { Icone } from '../icone/icone';

export interface OrigemLista {
  readonly rotulo: string;
  /** Rota do link; null quando a origem não tem tela para abrir (vira texto). */
  readonly rota: readonly unknown[] | null;
  /** Parâmetros de consulta do link (ex.: mes do Ponto). Opcional. */
  readonly consulta?: Readonly<Record<string, string>> | null;
}

/** Lista "De onde vem": links de 44 px. Mostra as origens recebidas e "… e mais N" quando o total é maior. */
@Component({
  selector: 'prax-lista-origens',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Icone],
  templateUrl: './lista-origens.html',
  styleUrl: './lista-origens.scss',
})
export class ListaOrigens {
  readonly origens = input.required<readonly OrigemLista[]>();
  /** Total de origens da verba (o servidor manda até 100). */
  readonly total = input.required<number>();

  protected readonly linhas = computed(() =>
    this.origens().map((origem) => ({
      rotulo: origem.rotulo,
      rota: origem.rota ? [...origem.rota] : null,
      consulta: origem.consulta ?? null,
    })),
  );
  protected readonly restantes = computed(() =>
    Math.max(0, this.total() - this.origens().length),
  );
}
