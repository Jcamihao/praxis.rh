import { ChangeDetectionStrategy, Component, input } from '@angular/core';

export type NomeIcone =
  | 'inicio'
  | 'pessoas'
  | 'admissoes'
  | 'empresas'
  | 'sino'
  | 'busca'
  | 'ponto'
  | 'ausencias'
  | 'lembretes'
  | 'mais'
  | 'menos'
  | 'fechar'
  | 'check'
  | 'alerta'
  | 'cadeado'
  | 'enviar'
  | 'link-quebrado'
  | 'sem-conexao'
  | 'lapis'
  | 'lixeira'
  | 'info'
  | 'escudo-alerta'
  | 'seta-cima'
  | 'seta-baixo'
  | 'chevron-baixo'
  | 'sair'
  | 'monitor'
  | 'recarregar'
  | 'seta-esquerda'
  | 'seta-direita'
  | 'chevron-direita'
  | 'clipboard-list'
  | 'clipboard-check'
  | 'layout-dashboard'
  | 'file-plus'
  | 'user-plus'
  | 'wallet'
  | 'bell-ring'
  | 'settings'
  | 'file-cog'
  | 'copiar'
  | 'olho'
  | 'download'
  | 'hand-coins'
  | 'triangle-alert'
  | 'shield-alert'
  | 'file-json'
  | 'olho-fechado'
  | 'clipe'
  | 'file-spreadsheet'
  | 'gift'
  | 'file-minus'
  | 'chart-column'
  | 'scale'
  | 'calendar-range'
  | 'flask-conical'
  | 'camera'
  | 'imagem'
  | 'historico'
  | 'arquivo';

/** Ícones do conjunto Lucide (traço 2, pontas arredondadas). Decorativo: o texto vem do vizinho. */
@Component({
  selector: 'prax-icone',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './icone.html',
  styleUrl: './icone.scss',
})
export class Icone {
  readonly nome = input.required<NomeIcone>();
}
