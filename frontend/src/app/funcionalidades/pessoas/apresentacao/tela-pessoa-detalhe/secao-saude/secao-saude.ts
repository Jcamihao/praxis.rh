import {
  ChangeDetectionStrategy,
  Component,
  inject,
  input,
  OnInit,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { Icone } from '../../../../../compartilhado/icone/icone';
import { SecaoEditorial } from '../../../../../compartilhado/secao-editorial/secao-editorial';
import { EstadoTelaDp } from '../../../../dp/apresentacao/estado-tela-dp/estado-tela-dp';
import { LinhaPessoaDp } from '../../../../dp/apresentacao/linha-pessoa-dp/linha-pessoa-dp';
import { PilulaDp } from '../../../../dp/apresentacao/pilula-dp/pilula-dp';
import { RotuloSaude } from '../../../../dp/apresentacao/rotulo-saude/rotulo-saude';
import { VazioDp } from '../../../../dp/apresentacao/vazio-dp/vazio-dp';
import { PROVEDORES_SAUDE_PESSOA } from '../../../../dp/provedores-saude-pessoa';
import { SecaoSaudeService } from './secao-saude.service';

/** Aba "Saúde e afastamentos" (só com o módulo DP): o que o DP guarda do vínculo atual, com atalhos para as telas do DP. */
@Component({
  selector: 'prax-secao-saude',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    EstadoTelaDp,
    Icone,
    LinhaPessoaDp,
    PilulaDp,
    RotuloSaude,
    RouterLink,
    SecaoEditorial,
    VazioDp,
  ],
  providers: [PROVEDORES_SAUDE_PESSOA, SecaoSaudeService],
  templateUrl: './secao-saude.html',
  styleUrl: './secao-saude.scss',
})
export class SecaoSaude implements OnInit {
  protected readonly servico = inject(SecaoSaudeService);
  readonly vinculoId = input.required<string>();

  ngOnInit(): void {
    this.recarregar();
  }

  protected recarregar(): void {
    void this.servico.carregar(this.vinculoId());
  }
}
