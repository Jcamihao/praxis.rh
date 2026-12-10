import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
} from '@angular/core';
import { AvisoErro } from '../../../../compartilhado/aviso-erro/aviso-erro';
import { Icone } from '../../../../compartilhado/icone/icone';
import {
  CabecalhoFolha,
  type EstatisticaFolha,
} from '../cabecalho-folha/cabecalho-folha';
import {
  TelaFolhaCompetenciasService,
  type LinhaMesFolha,
} from './tela-folha-competencias.service';

/** Folha F1 (Competências): doze meses do ano e o botão do próximo passo de cada um. */
@Component({
  selector: 'prax-tela-folha-competencias',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AvisoErro, CabecalhoFolha, Icone],
  providers: [TelaFolhaCompetenciasService],
  templateUrl: './tela-folha-competencias.html',
  styleUrl: './tela-folha-competencias.scss',
})
export class TelaFolhaCompetencias {
  protected readonly servico = inject(TelaFolhaCompetenciasService);

  protected readonly estatisticas = computed<EstatisticaFolha[]>(() => [
    { valor: String(this.servico.fechadas()), rotulo: 'fechadas' },
    { valor: String(this.servico.calculadas()), rotulo: 'calculada' },
    { valor: String(this.servico.abertas()), rotulo: 'aberta', destaque: true },
  ]);

  constructor() {
    void this.servico.iniciar();
  }

  protected escolherEmpresa(evento: Event): void {
    const id = (evento.target as HTMLSelectElement).value;
    void this.servico.escolherEmpresa(id);
  }

  protected acionar(linha: LinhaMesFolha): void {
    void this.servico.acionar(linha);
  }
}
