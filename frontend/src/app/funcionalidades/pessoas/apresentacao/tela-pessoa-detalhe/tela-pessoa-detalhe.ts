import { Location } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  inject,
  OnInit,
} from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { EsqueletoLista } from '../../../../compartilhado/esqueleto-lista/esqueleto-lista';
import { Icone } from '../../../../compartilhado/icone/icone';
import { Toast } from '../../../../compartilhado/toast/toast';
import { TelaFolhaPessoa } from '../../../folha/apresentacao/tela-folha-pessoa/tela-folha-pessoa';
import { SecaoAdmissoes } from './secao-admissoes/secao-admissoes';
import { SecaoDados } from './secao-dados/secao-dados';
import { SecaoVinculos } from './secao-vinculos/secao-vinculos';
import {
  TelaPessoaDetalheService,
  type Aba,
} from './tela-pessoa-detalhe.service';

/** Pessoa (detalhe, design Rodada 3): hero com abas Dados, Vínculos e Admissões ligadas. */
@Component({
  selector: 'prax-tela-pessoa-detalhe',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    EsqueletoLista,
    Icone,
    RouterLink,
    SecaoAdmissoes,
    SecaoDados,
    TelaFolhaPessoa,
    SecaoVinculos,
    Toast,
  ],
  providers: [TelaPessoaDetalheService],
  templateUrl: './tela-pessoa-detalhe.html',
  styleUrl: './tela-pessoa-detalhe.scss',
})
export class TelaPessoaDetalhe implements OnInit {
  protected readonly servico = inject(TelaPessoaDetalheService);
  private readonly rota = inject(ActivatedRoute);
  private readonly local = inject(Location);

  ngOnInit(): void {
    // A Nova pessoa manda o aviso no estado da navegação (o toast nasce aqui, na tela de destino).
    const estado = this.local.getState() as { aviso?: string } | null;
    if (estado?.aviso) this.servico.mostrarAviso(estado.aviso);
    this.recarregarTela();
  }

  protected recarregarTela(): void {
    void this.servico.carregar(this.rota.snapshot.paramMap.get('id') ?? '');
  }

  protected abrir(aba: Aba): void {
    this.servico.selecionarAba(aba);
  }
}
