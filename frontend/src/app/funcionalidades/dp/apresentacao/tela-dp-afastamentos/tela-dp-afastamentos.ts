import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ChipsEscolha } from '../../../../compartilhado/chips-escolha/chips-escolha';
import { Icone } from '../../../../compartilhado/icone/icone';
import { SecaoEditorial } from '../../../../compartilhado/secao-editorial/secao-editorial';
import { CabecalhoFolha } from '../../../folha/apresentacao/cabecalho-folha/cabecalho-folha';
import { AvisoPrazos } from '../aviso-prazos/aviso-prazos';
import { EstadoTelaDp } from '../estado-tela-dp/estado-tela-dp';
import { focarTituloAoEntrar } from '../foco-titulo';
import { LinhaPessoaDp } from '../linha-pessoa-dp/linha-pessoa-dp';
import { PilulaDp } from '../pilula-dp/pilula-dp';
import { PilulaPrazo } from '../pilula-prazo/pilula-prazo';
import { RotuloSaude } from '../rotulo-saude/rotulo-saude';
import { VazioDp } from '../vazio-dp/vazio-dp';
import { DialogoNovoAfastamento } from './dialogo-novo-afastamento/dialogo-novo-afastamento';
import {
  TelaDpAfastamentosService,
  type AbaAfastamentos,
} from './tela-dp-afastamentos.service';

type AbaVisivel = { chave: AbaAfastamentos; rotulo: string };

/** DP2 Afastamentos: lista com filtro Todos, Abertos e Fechados e por pessoa. */
@Component({
  selector: 'prax-tela-dp-afastamentos',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AvisoPrazos,
    CabecalhoFolha,
    ChipsEscolha,
    DialogoNovoAfastamento,
    EstadoTelaDp,
    Icone,
    LinhaPessoaDp,
    PilulaDp,
    PilulaPrazo,
    RotuloSaude,
    RouterLink,
    SecaoEditorial,
    VazioDp,
  ],
  providers: [TelaDpAfastamentosService],
  templateUrl: './tela-dp-afastamentos.html',
  styleUrl: './tela-dp-afastamentos.scss',
})
export class TelaDpAfastamentos {
  protected readonly servico = inject(TelaDpAfastamentosService);
  protected readonly abas: AbaVisivel[] = [
    { chave: 'todos', rotulo: 'Todos' },
    { chave: 'abertos', rotulo: 'Abertos' },
    { chave: 'fechados', rotulo: 'Fechados' },
  ];

  constructor() {
    focarTituloAoEntrar();
    void this.servico.iniciar();
  }
}
