import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { AvisoErro } from '../../../../compartilhado/aviso-erro/aviso-erro';
import { Icone } from '../../../../compartilhado/icone/icone';
import { CabecalhoFolha } from '../cabecalho-folha/cabecalho-folha';
import { TelaFolhaCustosService } from './tela-folha-custos.service';

/** Folha F9 (Custos): totais das competências fechadas do ano e encargos da empresa. */
@Component({
  selector: 'prax-tela-folha-custos',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AvisoErro, CabecalhoFolha, Icone],
  providers: [TelaFolhaCustosService],
  templateUrl: './tela-folha-custos.html',
  styleUrl: './tela-folha-custos.scss',
})
export class TelaFolhaCustos {
  protected readonly servico = inject(TelaFolhaCustosService);
  private readonly rota = inject(ActivatedRoute);

  constructor() {
    const consulta = this.rota.snapshot.queryParamMap;
    this.servico.preparar(
      consulta.get('empresaClienteId') ?? '',
      Number(consulta.get('ano')),
    );
    void this.servico.iniciar();
  }
}
