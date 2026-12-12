import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { contar } from '../../../../compartilhado/contar';
import { Avatar } from '../../../../compartilhado/avatar/avatar';
import { formatarDataIso } from '../../../../compartilhado/data-iso';
import { formatarSaldo, type Batidas } from '../../dominio/ponto';
import { DialogoAjusteMarcacao } from './dialogo-ajuste-marcacao/dialogo-ajuste-marcacao';
import { DialogoDesfazerAjuste } from './dialogo-desfazer-ajuste/dialogo-desfazer-ajuste';
import { TelaPontoService, type ItemPendencia } from './tela-ponto.service';
import { AvisoErro } from '../../../../compartilhado/aviso-erro/aviso-erro';

const ROTULO_SITUACAO: Record<string, string> = {
  PRESENTE: 'Presente',
  ATRASADO: 'Atrasado',
  AUSENTE: 'Ausente',
  EM_FERIAS: 'Em férias',
  NAO_UTIL: 'Dia de folga',
};

/** Ponto (design "Ponto"): pendências, quem chegou hoje e banco de horas da equipe. */
@Component({
  selector: 'prax-tela-ponto',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AvisoErro,
    Avatar,
    DialogoAjusteMarcacao,
    DialogoDesfazerAjuste,
    RouterLink,
  ],
  providers: [TelaPontoService],
  templateUrl: './tela-ponto.html',
  styleUrl: './tela-ponto.scss',
})
export class TelaPonto {
  protected readonly servico = inject(TelaPontoService);
  protected readonly contar = contar;
  protected readonly formatarSaldo = formatarSaldo;
  protected readonly formatarDataIso = formatarDataIso;

  constructor() {
    void this.servico.atualizar();
  }

  /** Horas de hoje no formato do design: 6h28 (sem "min"). */
  protected horasHoje(minutos: number | null): string {
    if (minutos === null) return '—';
    const resto = String(minutos % 60).padStart(2, '0');
    return `${Math.floor(minutos / 60)}h${resto}`;
  }

  /** Nome do celular: primeiro nome e inicial do último (Bruno C.). */
  protected nomeCurto(nome: string): string {
    const partes = nome.trim().split(/\s+/);
    if (partes.length < 2) return nome;
    return `${partes[0]} ${partes[partes.length - 1][0]}.`;
  }

  protected rotuloSituacao(situacao: string): string {
    return ROTULO_SITUACAO[situacao] ?? situacao;
  }

  protected rotuloPendencia(item: ItemPendencia): string {
    if (item.status === 'AJUSTADO') return 'Ajustado';
    if (item.status === 'LEMBRADO') return 'Lembrado';
    return 'Lembrar';
  }

  protected rotuloDiaPendencia(item: ItemPendencia): string {
    return `Sem registro de ponto em ${formatarDataIso(item.dia)}.`;
  }

  protected numeroSecao(indice: number): string {
    return String(indice + 1).padStart(2, '0');
  }

  protected lembrar(item: ItemPendencia): void {
    void this.servico.lembrarPendencia(item);
  }

  protected ajustar(item: ItemPendencia): void {
    this.servico.abrirAjuste(item);
  }

  protected pedirDesfazer(item: ItemPendencia): void {
    this.servico.pedirDesfazer(item);
  }

  protected confirmarDesfazer(): void {
    void this.servico.confirmarDesfazer();
  }

  protected salvarAjuste(batidas: Batidas & { observacao?: string }): void {
    void this.servico.salvarAjuste(batidas);
  }
}
