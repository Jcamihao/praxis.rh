import { Location } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  inject,
  OnInit,
} from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { SessaoStore } from '../../../auth/aplicacao/sessao.store';
import { EsqueletoLista } from '../../../../compartilhado/esqueleto-lista/esqueleto-lista';
import { Icone } from '../../../../compartilhado/icone/icone';
import { Toast } from '../../../../compartilhado/toast/toast';
import { TelaFolhaPessoa } from '../../../folha/apresentacao/tela-folha-pessoa/tela-folha-pessoa';
import { SecaoAdmissoes } from './secao-admissoes/secao-admissoes';
import { SecaoDados } from './secao-dados/secao-dados';
import { SecaoPanorama } from './secao-panorama/secao-panorama';
import { SecaoSaude } from './secao-saude/secao-saude';
import { SecaoVinculos } from './secao-vinculos/secao-vinculos';
import { PilulaDp } from '../../../../compartilhado/pilula-status/pilula-status';
import {
  pilulaDoPiorCaso,
  resumoContagemVencimento,
} from '../../dominio/documentos-vencendo';
import {
  TelaPessoaDetalheService,
  type Aba,
} from './tela-pessoa-detalhe.service';

/** Pessoa (detalhe, design Rodada 3): hero com abas Dados, Vínculos, Admissões ligadas, Folha e (com o DP ligado) Saúde e afastamentos. */
@Component({
  selector: 'prax-tela-pessoa-detalhe',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    EsqueletoLista,
    Icone,
    PilulaDp,
    RouterLink,
    SecaoAdmissoes,
    SecaoDados,
    SecaoPanorama,
    SecaoSaude,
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
  protected readonly comDp = inject(SessaoStore).temModulo('DP');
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

  protected readonly resumoContagem = resumoContagemVencimento;
  protected readonly pilulaPiorCaso = pilulaDoPiorCaso;

  protected abrir(aba: Aba): void {
    this.servico.selecionarAba(aba);
  }
}
