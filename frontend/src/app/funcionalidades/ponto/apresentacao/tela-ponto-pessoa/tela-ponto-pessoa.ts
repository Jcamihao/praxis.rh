import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { EsqueletoLista } from '../../../../compartilhado/esqueleto-lista/esqueleto-lista';
import { Icone } from '../../../../compartilhado/icone/icone';
import { Toast } from '../../../../compartilhado/toast/toast';
import { diaMes, nomeMes } from '../../dominio/mes-ponto';
import {
  formatarDuracao,
  formatarSaldo,
  type AjustePonto,
} from '../../dominio/ponto';
import { AbaBanco } from './aba-banco/aba-banco';
import { AbaJornada } from './aba-jornada/aba-jornada';
import { AbaMes } from './aba-mes/aba-mes';
import { SecaoFolhaMes } from './secao-folha-mes/secao-folha-mes';
import { DialogoAjustarBatidas } from './dialogo-ajustar-batidas/dialogo-ajustar-batidas';
import { DialogoApagarAjuste } from './dialogo-apagar-ajuste/dialogo-apagar-ajuste';
import {
  TelaPontoPessoaService,
  type AbaPonto,
} from './tela-ponto-pessoa.service';

/** Ponto de uma pessoa (Rodada 3): hero com totais e abas Mês, Banco de horas e Jornada. Feriados é tela própria (Rota /ponto/feriados). */
@Component({
  selector: 'prax-tela-ponto-pessoa',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AbaBanco,
    AbaJornada,
    AbaMes,
    SecaoFolhaMes,
    DialogoAjustarBatidas,
    DialogoApagarAjuste,
    EsqueletoLista,
    Icone,
    RouterLink,
    Toast,
  ],
  providers: [TelaPontoPessoaService],
  templateUrl: './tela-ponto-pessoa.html',
  styleUrl: './tela-ponto-pessoa.scss',
})
export class TelaPontoPessoa {
  protected readonly servico = inject(TelaPontoPessoaService);
  private readonly rota = inject(ActivatedRoute);
  private readonly roteador = inject(Router);
  protected readonly formatarDuracao = formatarDuracao;
  protected readonly formatarSaldo = formatarSaldo;
  protected readonly abas: { valor: AbaPonto; rotulo: string }[] = [
    { valor: 'mes', rotulo: 'Mês' },
    { valor: 'banco', rotulo: 'Banco de horas' },
    { valor: 'jornada', rotulo: 'Jornada' },
  ];

  constructor() {
    const abaRota: unknown = this.rota.snapshot.data['aba'];
    const abaInicial: AbaPonto =
      abaRota === 'banco' || abaRota === 'jornada' ? abaRota : 'mes';
    void this.servico.iniciar(
      this.rota.snapshot.paramMap.get('vinculoId') ?? '',
      abaInicial,
    );
  }

  protected urlAba(aba: AbaPonto): string[] {
    const vinculoId = this.rota.snapshot.paramMap.get('vinculoId') ?? '';
    return aba === 'mes' ? ['/ponto', vinculoId] : ['/ponto', vinculoId, aba];
  }

  /** Troca a aba na hora e leva a aba para a URL (Rodada 3: cada aba tem endereço). */
  protected abrirAba(aba: AbaPonto): void {
    this.servico.abrirAba(aba);
    void this.roteador.navigate(this.urlAba(aba)).catch(() => undefined);
  }

  protected nomeDoMes(): string {
    return nomeMes(this.servico.mes());
  }

  /** "+2h em 14/11: Plantão no fechamento do mês." */
  protected resumoAjuste(ajuste: AjustePonto): string {
    const valor = formatarSaldo(ajuste.minutos);
    return `${valor} em ${diaMes(ajuste.dia)}: ${ajuste.motivo}.`;
  }
}
