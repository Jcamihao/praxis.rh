import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { AvisoErro } from '../../../../compartilhado/aviso-erro/aviso-erro';
import { Icone } from '../../../../compartilhado/icone/icone';
import { ListaOrigens } from '../../../../compartilhado/lista-origens/lista-origens';
import { reais } from '../../dominio/folha';
import { CabecalhoFolha } from '../cabecalho-folha/cabecalho-folha';
import { TelaFolhaHoleriteService } from './tela-folha-holerite.service';

/** Folha F4 (Holerite): verbas, totais e bases de uma linha, com PDF. */
@Component({
  selector: 'prax-tela-folha-holerite',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AvisoErro, CabecalhoFolha, Icone, ListaOrigens],
  providers: [TelaFolhaHoleriteService],
  templateUrl: './tela-folha-holerite.html',
  styleUrl: './tela-folha-holerite.scss',
})
export class TelaFolhaHolerite {
  protected readonly servico = inject(TelaFolhaHoleriteService);
  private readonly rota = inject(ActivatedRoute);
  private readonly competenciaId: string;

  constructor() {
    const rota = this.rota.snapshot;
    this.competenciaId = rota.paramMap.get('id') ?? '';
    this.servico.preparar(rota.paramMap.get('linhaId') ?? '');
    void this.servico.iniciar();
  }

  protected reais = reais;

  protected linhasLink(): unknown[] {
    return ['/folha/competencias', this.competenciaId, 'linhas'];
  }

  protected linhasParametros(): Record<string, string> {
    const consulta = this.rota.snapshot.queryParamMap;
    return {
      empresaClienteId: consulta.get('empresaClienteId') ?? '',
      ano: consulta.get('ano') ?? '',
    };
  }
}
