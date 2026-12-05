import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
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
import { AbaFeriados } from './aba-feriados/aba-feriados';
import { AbaJornada } from './aba-jornada/aba-jornada';
import { AbaMes } from './aba-mes/aba-mes';
import { DialogoAjustarBatidas } from './dialogo-ajustar-batidas/dialogo-ajustar-batidas';
import { DialogoApagarAjuste } from './dialogo-apagar-ajuste/dialogo-apagar-ajuste';
import {
  TelaPontoPessoaService,
  type AbaPonto,
} from './tela-ponto-pessoa.service';

/** Ponto de uma pessoa (Rodada 3): hero com totais e abas Mês, Banco de horas, Jornada e Feriados. */
@Component({
  selector: 'prax-tela-ponto-pessoa',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AbaBanco,
    AbaFeriados,
    AbaJornada,
    AbaMes,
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
  protected readonly formatarDuracao = formatarDuracao;
  protected readonly formatarSaldo = formatarSaldo;
  protected readonly abas: { valor: AbaPonto; rotulo: string }[] = [
    { valor: 'mes', rotulo: 'Mês' },
    { valor: 'banco', rotulo: 'Banco de horas' },
    { valor: 'jornada', rotulo: 'Jornada' },
    { valor: 'feriados', rotulo: 'Feriados' },
  ];

  constructor() {
    void this.servico.iniciar(
      this.rota.snapshot.paramMap.get('vinculoId') ?? '',
    );
  }

  protected nomeDoMes(): string {
    return nomeMes(this.servico.mes());
  }

  /** "+2h em 14/11: Plantão no fechamento do mês." */
  protected resumoAjuste(ajuste: AjustePonto): string {
    const valor = formatarSaldo(ajuste.minutos).replace('-', '−');
    return `${valor} em ${diaMes(ajuste.dia)}: ${ajuste.motivo}.`;
  }
}
