import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import { ROTULOS_GRAU_RISCO, type GrauRisco } from '../../dominio/pgr';
import {
  PilulaDp,
  type FormaPilulaDp,
  type TomPilulaDp,
} from '../pilula-dp/pilula-dp';

const ESTILO_POR_GRAU: Record<
  GrauRisco,
  { tom: TomPilulaDp; forma: FormaPilulaDp }
> = {
  GRAU_1: { tom: 'cinza', forma: 'cheio' },
  GRAU_2: { tom: 'azul', forma: 'cheio' },
  GRAU_3: { tom: 'amarelo', forma: 'cheio' },
  GRAU_4: { tom: 'rosa', forma: 'vazado' },
};

/** Pílula do grau de risco do PGR. O texto diz o grau; a cor e a forma só reforçam. */
@Component({
  selector: 'prax-pilula-grau',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PilulaDp],
  template:
    '<prax-pilula-dp [rotulo]="rotulo()" [tom]="estilo().tom" [forma]="estilo().forma" />',
})
export class PilulaGrau {
  readonly grau = input.required<GrauRisco>();

  protected readonly estilo = computed(() => ESTILO_POR_GRAU[this.grau()]);
  protected readonly rotulo = computed(() => ROTULOS_GRAU_RISCO[this.grau()]);
}
