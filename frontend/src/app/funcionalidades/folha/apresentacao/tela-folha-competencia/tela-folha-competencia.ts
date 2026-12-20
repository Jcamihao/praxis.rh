import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  inject,
  Injector,
} from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Avatar } from '../../../../compartilhado/avatar/avatar';
import { AvisoErro } from '../../../../compartilhado/aviso-erro/aviso-erro';
import { Icone } from '../../../../compartilhado/icone/icone';
import { PilulaDp } from '../../../../compartilhado/pilula-status/pilula-status';
import { SeloRegraValidacao } from '../../../../compartilhado/selo-regra-validacao/selo-regra-validacao';
import { CabecalhoFolha } from '../cabecalho-folha/cabecalho-folha';
import { DialogoAdiantamento } from './dialogo-adiantamento/dialogo-adiantamento';
import { DialogoDesconto } from './dialogo-desconto/dialogo-desconto';
import { DialogoExportar } from './dialogo-exportar/dialogo-exportar';
import { DialogoReabrir } from './dialogo-reabrir/dialogo-reabrir';
import { TelaFolhaCompetenciaService } from './tela-folha-competencia.service';
import type { FormatoExportacao } from '../../dominio/exportacao';
import {
  AVISO_AUTORIZACAO_DESCONTO,
  reais,
  ROTULO_SITUACAO_DESCONTO,
  ROTULO_TIPO_DESCONTO,
  type SituacaoDesconto,
  type TipoDesconto,
} from '../../dominio/folha';

/** Folha F2 (Competência do mês): as quatro etapas e o botão da etapa atual. */
@Component({
  selector: 'prax-tela-folha-competencia',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    Avatar,
    AvisoErro,
    CabecalhoFolha,
    DialogoAdiantamento,
    DialogoDesconto,
    DialogoExportar,
    DialogoReabrir,
    Icone,
    PilulaDp,
    RouterLink,
    SeloRegraValidacao,
  ],
  providers: [TelaFolhaCompetenciaService],
  templateUrl: './tela-folha-competencia.html',
  styleUrl: './tela-folha-competencia.scss',
})
export class TelaFolhaCompetencia {
  protected readonly servico = inject(TelaFolhaCompetenciaService);
  private readonly rota = inject(ActivatedRoute);
  private readonly elemento = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injetor = inject(Injector);

  constructor() {
    const id = this.rota.snapshot.paramMap.get('id') ?? '';
    const consulta = this.rota.snapshot.queryParamMap;
    this.servico.preparar(
      consulta.get('empresaClienteId') ?? '',
      Number(consulta.get('ano')),
      id,
    );
    const abrirConferir = consulta.get('etapa') === 'conferir';
    void this.servico.iniciar().then(() => {
      if (abrirConferir) this.irParaConferir();
    });
  }

  /** Pendência "Horas extras acima do teto": abre a etapa Conferir (?etapa=conferir). */
  private irParaConferir(): void {
    afterNextRender(
      () =>
        this.elemento.nativeElement
          .querySelector('#passo-conferir')
          ?.scrollIntoView({ block: 'start' }),
      { injector: this.injetor },
    );
  }

  protected readonly aviso = AVISO_AUTORIZACAO_DESCONTO;
  protected readonly reais = reais;

  protected rotuloTipo(tipo: TipoDesconto): string {
    return ROTULO_TIPO_DESCONTO[tipo];
  }

  protected rotuloSituacao(situacao: SituacaoDesconto): string {
    return ROTULO_SITUACAO_DESCONTO[situacao];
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
