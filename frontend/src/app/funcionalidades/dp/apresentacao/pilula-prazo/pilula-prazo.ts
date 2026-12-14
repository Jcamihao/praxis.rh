import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import type {
  NivelUrgencia,
  UrgenciaPrazo,
} from '../../dominio/urgencia-prazo';
import {
  PilulaDp,
  type FormaPilulaDp,
  type TomPilulaDp,
} from '../pilula-dp/pilula-dp';

const ESTILO_POR_NIVEL: Record<
  NivelUrgencia,
  { tom: TomPilulaDp; forma: FormaPilulaDp }
> = {
  perto: { tom: 'amarelo', forma: 'cheio' },
  vencido: { tom: 'rosa', forma: 'vazado' },
  ok: { tom: 'azul', forma: 'cheio' },
};

/** Pílula de urgência de prazo: perto (amarelo), vencido (rosa, quadrado vazado) ou ok (azul). O texto diz os dias. */
@Component({
  selector: 'prax-pilula-prazo',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PilulaDp],
  template:
    '<prax-pilula-dp [rotulo]="rotulo()" [tom]="estilo().tom" [forma]="estilo().forma" />',
})
export class PilulaPrazo {
  readonly urgencia = input.required<UrgenciaPrazo>();
  readonly prefixo = input('');

  protected readonly estilo = computed(
    () => ESTILO_POR_NIVEL[this.urgencia().nivel],
  );
  protected readonly rotulo = computed(
    () => this.prefixo() + this.urgencia().texto,
  );
}
