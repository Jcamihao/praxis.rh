import {
  ChangeDetectionStrategy,
  Component,
  signal,
  ViewEncapsulation,
} from '@angular/core';
import { criarSessaoFormulario } from '../../../../nucleo/formularios/sessao-formulario';
import { REGRAS_AVISO } from '../../dominio/validacao-aviso';

@Component({
  selector: 'section[prax-em-breve]',
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  templateUrl: './em-breve.html',
  styleUrl: './em-breve.scss',
  host: { class: 'section', id: 'em-breve', 'aria-labelledby': 't-breve' },
})
export class EmBreve {
  protected readonly modulosEmBreve: readonly string[] = [
    'Folha de pagamento',
    'DP',
  ];
  protected readonly sessao = criarSessaoFormulario('aviso', REGRAS_AVISO);
  protected readonly avisado = signal(false);

  protected async aoEnviar(evento: Event): Promise<void> {
    evento.preventDefault();
    const desfecho = await this.sessao.enviar(evento.target as HTMLFormElement);
    if (desfecho === 'enviado') this.avisado.set(true);
  }
}
