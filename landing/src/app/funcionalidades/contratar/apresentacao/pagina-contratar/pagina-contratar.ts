import {
  ChangeDetectionStrategy,
  Component,
  inject,
  ViewEncapsulation,
} from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';
import { Rodape } from '../../../landing/apresentacao/rodape/rodape';
import { PAGINA_CONTRATAR } from '../../dominio/pagina-contratar';
import { CabecalhoContratar } from '../cabecalho-contratar/cabecalho-contratar';
import { FormularioContratar } from '../formulario-contratar/formulario-contratar';

@Component({
  selector: 'prax-pagina-contratar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  imports: [CabecalhoContratar, FormularioContratar, Rodape],
  templateUrl: './pagina-contratar.html',
  styleUrl: './pagina-contratar.scss',
})
export class PaginaContratar {
  constructor() {
    inject(Title).setTitle(PAGINA_CONTRATAR.titulo);
    const meta = inject(Meta);
    meta.updateTag({
      name: 'description',
      content: PAGINA_CONTRATAR.descricao,
    });
    meta.updateTag({ name: 'robots', content: PAGINA_CONTRATAR.robots });
  }
}
