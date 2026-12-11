import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { AvisoErro } from '../../../../compartilhado/aviso-erro/aviso-erro';
import { Icone } from '../../../../compartilhado/icone/icone';
import { CabecalhoFolha } from '../cabecalho-folha/cabecalho-folha';
import { DialogoAdiantamento } from './dialogo-adiantamento/dialogo-adiantamento';
import { DialogoExportar } from './dialogo-exportar/dialogo-exportar';
import { DialogoReabrir } from './dialogo-reabrir/dialogo-reabrir';
import { TelaFolhaCompetenciaService } from './tela-folha-competencia.service';
import type { FormatoExportacao } from '../../dominio/exportacao';

/** Folha F2 (Competência do mês): as quatro etapas e o botão da etapa atual. */
@Component({
  selector: 'prax-tela-folha-competencia',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AvisoErro,
    CabecalhoFolha,
    DialogoAdiantamento,
    DialogoExportar,
    DialogoReabrir,
    Icone,
    RouterLink,
  ],
  providers: [TelaFolhaCompetenciaService],
  templateUrl: './tela-folha-competencia.html',
  styleUrl: './tela-folha-competencia.scss',
})
export class TelaFolhaCompetencia {
  protected readonly servico = inject(TelaFolhaCompetenciaService);
  private readonly rota = inject(ActivatedRoute);

  constructor() {
    const id = this.rota.snapshot.paramMap.get('id') ?? '';
    const consulta = this.rota.snapshot.queryParamMap;
    this.servico.preparar(
      consulta.get('empresaClienteId') ?? '',
      Number(consulta.get('ano')),
      id,
    );
    void this.servico.iniciar();
  }

  protected consolidar(): void {
    void this.servico.consolidarAgora();
  }

  protected calcular(): void {
    void this.servico.calcularAgora();
  }

  protected fechar(): void {
    void this.servico.fecharAgora();
  }

  protected exportar(formato: FormatoExportacao): void {
    void this.servico.exportarAgora(formato);
  }

  protected parametros(): Record<string, string> {
    const competencia = this.servico.competencia();
    return {
      empresaClienteId: competencia?.empresaClienteId ?? '',
      ano: String(competencia?.ano ?? ''),
    };
  }
}
