import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { AvisoErro } from '../../../../compartilhado/aviso-erro/aviso-erro';
import { Icone } from '../../../../compartilhado/icone/icone';
import { mascararData } from '../../../../compartilhado/data-br';
import { CabecalhoFolha } from '../cabecalho-folha/cabecalho-folha';
import type { AvisoRescisao, TipoRescisao } from '../../dominio/rescisao';
import { TelaFolhaRescisaoService } from './tela-folha-rescisao.service';

type OpcaoRescisao<T extends string> = {
  valor: T;
  rotulo: string;
  indisponivel?: boolean;
};

/** Folha F8 (Rescisão): simular e gravar o cálculo das verbas rescisórias de um vínculo. */
@Component({
  selector: 'prax-tela-folha-rescisao',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AvisoErro, CabecalhoFolha, Icone],
  providers: [TelaFolhaRescisaoService],
  templateUrl: './tela-folha-rescisao.html',
  styleUrl: './tela-folha-rescisao.scss',
})
export class TelaFolhaRescisao {
  protected readonly servico = inject(TelaFolhaRescisaoService);
  private readonly rota = inject(ActivatedRoute);

  protected readonly tipos: OpcaoRescisao<TipoRescisao>[] = [
    { valor: 'SEM_JUSTA_CAUSA', rotulo: 'Sem justa causa' },
    { valor: 'PEDIDO', rotulo: 'Pedido de demissão' },
    { valor: 'JUSTA_CAUSA', rotulo: 'Justa causa' },
    { valor: 'ACORDO', rotulo: 'Acordo', indisponivel: true },
  ];
  protected readonly avisos: OpcaoRescisao<AvisoRescisao>[] = [
    { valor: 'TRABALHADO', rotulo: 'Trabalhado' },
    { valor: 'INDENIZADO', rotulo: 'Indenizado' },
    { valor: 'NINGUEM', rotulo: 'Sem aviso' },
  ];

  constructor() {
    this.servico.preparar(
      this.rota.snapshot.queryParamMap.get('empresaClienteId') ?? '',
    );
    void this.servico.iniciar();
  }

  protected escolherVinculo(evento: Event): void {
    this.servico.definir(
      'vinculoId',
      (evento.target as HTMLSelectElement).value,
    );
  }

  protected escolherTipo(tipo: TipoRescisao): void {
    this.servico.definir('tipo', tipo);
  }

  protected escolherAviso(aviso: AvisoRescisao): void {
    this.servico.definir('aviso', aviso);
  }

  protected lerData(evento: Event): void {
    this.servico.definir(
      'dataDesligamento',
      mascararData((evento.target as HTMLInputElement).value),
    );
  }

  protected lerTexto(
    campo:
      | 'saldoSalariosDias'
      | 'feriasVencidasDias'
      | 'avosFeriasProporcionais'
      | 'saldoFgts',
    evento: Event,
  ): void {
    this.servico.definir(campo, (evento.target as HTMLInputElement).value);
  }

  protected alternarConcessivo(evento: Event): void {
    this.servico.definir(
      'feriasForaDoConcessivo',
      (evento.target as HTMLInputElement).checked,
    );
  }
}
