import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
} from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { AvisoErro } from '../../../../compartilhado/aviso-erro/aviso-erro';
import { Icone } from '../../../../compartilhado/icone/icone';
import { DialogoNovaCompetencia } from './dialogo-nova-competencia/dialogo-nova-competencia';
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
  imports: [AvisoErro, CabecalhoFolha, DialogoNovaCompetencia, Icone],
  providers: [TelaFolhaCompetenciasService],
  templateUrl: './tela-folha-competencias.html',
  styleUrl: './tela-folha-competencias.scss',
})
export class TelaFolhaCompetencias {
  protected readonly servico = inject(TelaFolhaCompetenciasService);

  protected readonly estatisticas = computed<EstatisticaFolha[]>(() => {
    const s = this.servico;
    const itens: EstatisticaFolha[] = [
      {
        valor: String(s.fechadas()),
        rotulo: s.fechadas() === 1 ? 'fechada' : 'fechadas',
      },
    ];
    if (s.calculadas() > 0) {
      itens.push({
        valor: String(s.calculadas()),
        rotulo: s.calculadas() === 1 ? 'calculada' : 'calculadas',
      });
    }
    if (s.abertas() > 0) {
      itens.push({
        valor: String(s.abertas()),
        rotulo: s.abertas() === 1 ? 'aberta' : 'abertas',
        destaque: true,
      });
    } else if (s.semCompetencia() > 0) {
      itens.push({
        valor: String(s.semCompetencia()),
        rotulo: 'sem competência',
        destaque: true,
      });
    }
    return itens;
  });

  constructor() {
    const preferida = inject(ActivatedRoute).snapshot.queryParamMap.get(
      'empresaClienteId',
    );
    void this.servico.iniciar(preferida);
  }

  protected escolherEmpresa(evento: Event): void {
    const id = (evento.target as HTMLSelectElement).value;
    void this.servico.escolherEmpresa(id);
  }

  protected acionar(linha: LinhaMesFolha): void {
    void this.servico.acionar(linha);
  }
}
