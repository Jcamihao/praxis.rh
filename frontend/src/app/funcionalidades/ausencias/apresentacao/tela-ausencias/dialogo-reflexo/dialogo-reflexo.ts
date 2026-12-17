import {
  ChangeDetectionStrategy,
  Component,
  inject,
  input,
  OnInit,
  output,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { DialogoModal } from '../../../../../compartilhado/dialogo-modal/dialogo-modal';
import { EsqueletoLista } from '../../../../../compartilhado/esqueleto-lista/esqueleto-lista';
import { Icone } from '../../../../../compartilhado/icone/icone';
import { SeloRegraValidacao } from '../../../../../compartilhado/selo-regra-validacao/selo-regra-validacao';
import { EstimarReflexoUseCase } from '../../../aplicacao/estimar-reflexo.use-case';
import { RepositorioReflexo } from '../../../aplicacao/repositorio-reflexo';
import { RepositorioReflexoHttp } from '../../../infra/repositorio-reflexo.http';
import { DialogoReflexoService } from './dialogo-reflexo.service';

/** Diálogo "Reflexo na folha.": diferença em relação a não ter a ausência, por competência. */
@Component({
  selector: 'prax-dialogo-reflexo',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DialogoModal,
    EsqueletoLista,
    Icone,
    RouterLink,
    SeloRegraValidacao,
  ],
  providers: [
    DialogoReflexoService,
    EstimarReflexoUseCase,
    { provide: RepositorioReflexo, useClass: RepositorioReflexoHttp },
  ],
  templateUrl: './dialogo-reflexo.html',
  styleUrl: './dialogo-reflexo.scss',
})
export class DialogoReflexo implements OnInit {
  readonly pedidoId = input.required<string>();
  readonly vinculoId = input.required<string>();
  readonly fechar = output<void>();
  protected readonly servico = inject(DialogoReflexoService);

  ngOnInit(): void {
    void this.servico.carregar(this.pedidoId());
  }
}
