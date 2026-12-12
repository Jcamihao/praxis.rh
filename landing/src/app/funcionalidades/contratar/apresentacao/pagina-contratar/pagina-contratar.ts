import {
  ChangeDetectionStrategy,
  Component,
  inject,
  ViewEncapsulation,
} from '@angular/core';
import { LINKS_FORMULARIOS } from '../../../../nucleo/formularios/token-links-formularios';
import { ServicoSeo } from '../../../../nucleo/seo/servico-seo';
import { Rodape } from '../../../landing/apresentacao/rodape/rodape';
import { SEO_CONTRATAR } from '../../dominio/pagina-contratar';
import { CabecalhoContratar } from '../cabecalho-contratar/cabecalho-contratar';

@Component({
  selector: 'prax-pagina-contratar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  imports: [CabecalhoContratar, Rodape],
  templateUrl: './pagina-contratar.html',
  styleUrl: './pagina-contratar.scss',
})
export class PaginaContratar {
  protected readonly links = inject(LINKS_FORMULARIOS);

  constructor() {
    inject(ServicoSeo).aplicar(SEO_CONTRATAR);
  }
}
