import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { Icone } from '../../../../compartilhado/icone/icone';
import { ROTULO_DADO_DE_SAUDE } from '../../dominio/textos-dp';

/** Etiqueta "Dado de saúde" (cadeado e texto) nos títulos de seção, de campo e do topo. */
@Component({
  selector: 'prax-rotulo-saude',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icone],
  template: '<prax-icone nome="cadeado" />{{ texto }}',
  styleUrl: './rotulo-saude.scss',
  host: { '[class.escuro]': "tom() === 'escuro'" },
})
export class RotuloSaude {
  readonly tom = input<'claro' | 'escuro'>('claro');
  protected readonly texto = ROTULO_DADO_DE_SAUDE;
}
