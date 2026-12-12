import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ServicoSeo } from '../../../../nucleo/seo/servico-seo';
import { SEO_LANDING } from '../../dominio/seo-landing';
import { ChamadaFinal } from '../chamada-final/chamada-final';
import { ComoFunciona } from '../como-funciona/como-funciona';
import { EmBreve } from '../em-breve/em-breve';
import { Modulos } from '../modulos/modulos';
import { Navbar } from '../navbar/navbar';
import { Perguntas } from '../perguntas/perguntas';
import { Problema } from '../problema/problema';
import { Rodape } from '../rodape/rodape';
import { Seguranca } from '../seguranca/seguranca';
import { Topo } from '../topo/topo';

@Component({
  selector: 'prax-pagina-landing',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    Navbar,
    Topo,
    Problema,
    Modulos,
    ComoFunciona,
    EmBreve,
    Seguranca,
    Perguntas,
    ChamadaFinal,
    Rodape,
  ],
  templateUrl: './pagina-landing.html',
  styleUrl: './pagina-landing.scss',
})
export class PaginaLanding {
  constructor() {
    inject(ServicoSeo).aplicar(SEO_LANDING);
  }
}
