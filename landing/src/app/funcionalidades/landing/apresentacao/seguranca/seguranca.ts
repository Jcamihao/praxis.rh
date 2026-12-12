import {
  ChangeDetectionStrategy,
  Component,
  ViewEncapsulation,
} from '@angular/core';

interface ItemSeguranca {
  readonly icone: 'dados' | 'cifra' | 'perfil' | 'registro';
  readonly titulo: string;
}

@Component({
  selector: 'section[prax-seguranca]',
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  templateUrl: './seguranca.html',
  styleUrl: './seguranca.scss',
  host: { class: 'section', id: 'seguranca', 'aria-labelledby': 't-seg' },
})
export class Seguranca {
  protected readonly itens: readonly ItemSeguranca[] = [
    { icone: 'dados', titulo: 'Dados separados' },
    { icone: 'cifra', titulo: 'Informações cifradas' },
    { icone: 'perfil', titulo: 'Acesso por perfil' },
    { icone: 'registro', titulo: 'Ações registradas' },
  ];
}
