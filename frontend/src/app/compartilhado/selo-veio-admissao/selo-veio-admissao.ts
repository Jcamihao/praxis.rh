import { ChangeDetectionStrategy, Component } from '@angular/core';
import { Icone } from '../icone/icone';

/** Etiqueta cinza "Veio da admissão" nas seções do mestre geradas pela admissão (mesmo padrão da dica sensível). */
@Component({
  selector: 'prax-selo-veio-admissao',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icone],
  templateUrl: './selo-veio-admissao.html',
  styleUrl: './selo-veio-admissao.scss',
})
export class SeloVeioAdmissao {}
