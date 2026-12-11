import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  ElementRef,
  inject,
  signal,
  viewChild,
  ViewEncapsulation,
} from '@angular/core';
import { criarSessaoFormulario } from '../../../../nucleo/formularios/sessao-formulario';
import { mascararCnpj } from '../../dominio/cnpj';
import { mascararTelefone } from '../../dominio/telefone';
import { REGRAS_CONTRATAR } from '../../dominio/validacao-contratar';

@Component({
  selector: 'div[prax-formulario-contratar]',
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  templateUrl: './formulario-contratar.html',
  styleUrl: './formulario-contratar.scss',
  host: { class: 'form-card' },
})
export class FormularioContratar {
  private readonly deteccao = inject(ChangeDetectorRef);
  private readonly caixaSucesso =
    viewChild.required<ElementRef<HTMLElement>>('caixaSucesso');

  protected readonly sessao = criarSessaoFormulario(
    'contratar',
    REGRAS_CONTRATAR,
  );
  protected readonly concluido = signal(false);
  protected readonly mascararCnpj = mascararCnpj;
  protected readonly mascararTelefone = mascararTelefone;

  protected async aoEnviar(evento: Event): Promise<void> {
    evento.preventDefault();
    const desfecho = await this.sessao.enviar(evento.target as HTMLFormElement);
    if (desfecho === 'enviado') {
      this.concluido.set(true);
      this.deteccao.detectChanges();
      this.caixaSucesso().nativeElement.focus();
    }
  }
}
