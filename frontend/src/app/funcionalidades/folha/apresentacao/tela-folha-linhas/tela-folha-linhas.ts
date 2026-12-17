import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { AvisoErro } from '../../../../compartilhado/aviso-erro/aviso-erro';
import { Avatar } from '../../../../compartilhado/avatar/avatar';
import { Icone } from '../../../../compartilhado/icone/icone';
import { ListaOrigens } from '../../../../compartilhado/lista-origens/lista-origens';
import type { LinhaComPessoa } from '../../aplicacao/carregar-linhas.use-case';
import {
  incidenciaVerba,
  reais,
  reaisComSinal,
  rotuloVerba,
  type VerbaFolha,
} from '../../dominio/folha';
import { CabecalhoFolha } from '../cabecalho-folha/cabecalho-folha';
import { TelaFolhaLinhasService } from './tela-folha-linhas.service';

/** Folha F3 (Linhas): uma linha por pessoa; abrir mostra as verbas e o holerite. */
@Component({
  selector: 'prax-tela-folha-linhas',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AvisoErro, Avatar, CabecalhoFolha, Icone, ListaOrigens, RouterLink],
  providers: [TelaFolhaLinhasService],
  templateUrl: './tela-folha-linhas.html',
  styleUrl: './tela-folha-linhas.scss',
})
export class TelaFolhaLinhas {
  protected readonly servico = inject(TelaFolhaLinhasService);
  private readonly rota = inject(ActivatedRoute);
  private readonly competenciaId: string;

  constructor() {
    const consulta = this.rota.snapshot.queryParamMap;
    this.competenciaId = this.rota.snapshot.paramMap.get('id') ?? '';
    this.servico.preparar(
      consulta.get('empresaClienteId') ?? '',
      Number(consulta.get('ano')),
      this.competenciaId,
    );
    void this.servico.iniciar();
  }

  protected competenciaLink(): unknown[] {
    return ['/folha/competencias', this.competenciaId];
  }

  protected holeriteLink(linha: LinhaComPessoa): unknown[] {
    return [...this.competenciaLink(), 'linhas', linha.id, 'holerite'];
  }

  protected reais = reais;
  protected reaisComSinal = reaisComSinal;
  protected rotuloVerba = rotuloVerba;
  protected incidenciaVerba = incidenciaVerba;

  protected verbasOrdenadas(linha: LinhaComPessoa): VerbaFolha[] {
    return [
      ...linha.verbas.filter((v) => v.evento === 'PROVENTO'),
      ...linha.verbas.filter((v) => v.evento === 'DEDUCAO'),
    ];
  }

  protected voltarParametros(): Record<string, string> {
    const competencia = this.servico.competencia();
    return {
      empresaClienteId: competencia?.empresaClienteId ?? '',
      ano: String(competencia?.ano ?? ''),
    };
  }
}
