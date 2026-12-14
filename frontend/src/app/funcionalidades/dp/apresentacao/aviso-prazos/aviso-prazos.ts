import { ChangeDetectionStrategy, Component } from '@angular/core';
import { Icone } from '../../../../compartilhado/icone/icone';
import { AVISO_PRAZOS_EM_VALIDACAO } from '../../dominio/textos-dp';

/** Aviso fixo sob toda lista de prazos calculados. O texto vive numa constante única (textos-dp). */
@Component({
  selector: 'prax-aviso-prazos',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icone],
  template: '<prax-icone nome="info" />{{ texto }}',
  styles: `
    :host {
      display: flex;
      align-items: center;
      gap: 8px;
      font-size: 13px;
      line-height: 1.45;
      color: var(--prax-cinza);
    }

    prax-icone {
      font-size: 11.2px;
    }
  `,
})
export class AvisoPrazos {
  protected readonly texto = AVISO_PRAZOS_EM_VALIDACAO;
}
