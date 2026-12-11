import {
  ChangeDetectionStrategy,
  Component,
  inject,
  ViewEncapsulation,
} from '@angular/core';
import { ServicoSeo } from '../../../../nucleo/seo/servico-seo';
import { Rodape } from '../../../landing/apresentacao/rodape/rodape';
import { SEO_CONTRATAR } from '../../dominio/pagina-contratar';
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
    inject(ServicoSeo).aplicar(SEO_CONTRATAR);
  }
}
