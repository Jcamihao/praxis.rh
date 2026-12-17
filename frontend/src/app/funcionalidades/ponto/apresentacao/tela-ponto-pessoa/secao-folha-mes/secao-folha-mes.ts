import {
  ChangeDetectionStrategy,
  Component,
  inject,
  input,
  OnInit,
} from '@angular/core';
import { AvisoErro } from '../../../../../compartilhado/aviso-erro/aviso-erro';
import { ChipsDia } from '../../../../../compartilhado/chips-dia/chips-dia';
import { ChipsEscolha } from '../../../../../compartilhado/chips-escolha/chips-escolha';
import { EsqueletoLista } from '../../../../../compartilhado/esqueleto-lista/esqueleto-lista';
import { Icone } from '../../../../../compartilhado/icone/icone';
import { SecaoEditorial } from '../../../../../compartilhado/secao-editorial/secao-editorial';
import { SeloRegraValidacao } from '../../../../../compartilhado/selo-regra-validacao/selo-regra-validacao';
import { CarregarVisaoFolhaUseCase } from '../../../aplicacao/carregar-visao-folha.use-case';
import { RepositorioVisaoFolha } from '../../../aplicacao/repositorio-visao-folha';
import { RepositorioVisaoFolhaHttp } from '../../../infra/repositorio-visao-folha.http';
import { mesComBarra } from '../../../dominio/folha-ponto';
import { SecaoFolhaMesService } from './secao-folha-mes.service';

/** Bloco "02 Como a folha vê este mês": leitura do que a folha recebeu do ponto. Só leitura. */
@Component({
  selector: 'prax-secao-folha-mes',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AvisoErro,
    ChipsDia,
    ChipsEscolha,
    EsqueletoLista,
    Icone,
    SecaoEditorial,
    SeloRegraValidacao,
  ],
  providers: [
    SecaoFolhaMesService,
    CarregarVisaoFolhaUseCase,
    { provide: RepositorioVisaoFolha, useClass: RepositorioVisaoFolhaHttp },
  ],
  templateUrl: './secao-folha-mes.html',
  styleUrl: './secao-folha-mes.scss',
})
export class SecaoFolhaMes implements OnInit {
  readonly vinculoId = input.required<string>();
  readonly mesInicial = input.required<string>();
  protected readonly servico = inject(SecaoFolhaMesService);
  protected readonly mesComBarra = mesComBarra;

  ngOnInit(): void {
    if (!this.servico.comFolha) return;
    void this.servico.iniciar(this.vinculoId(), this.mesInicial());
  }
}
