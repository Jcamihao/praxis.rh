import {
  ChangeDetectionStrategy,
  Component,
  ViewEncapsulation,
} from '@angular/core';
import { PalcoTela } from '../../../../compartilhado/apresentacao/palco-tela/palco-tela';
import type { TelaApp } from '../../dominio/tela-app';

interface Modulo {
  readonly etiqueta: string;
  readonly titulo: string;
  readonly descricao: string;
  readonly tela: TelaApp;
}

@Component({
  selector: 'section[prax-modulos]',
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  imports: [PalcoTela],
  templateUrl: './modulos.html',
  styleUrl: './modulos.scss',
  host: { class: 'section', id: 'modulos', 'aria-labelledby': 't-modulos' },
})
export class Modulos {
  protected readonly modulos: readonly Modulo[] = [
    {
      etiqueta: '01 / 04',
      titulo: 'Pessoas',
      descricao:
        'O cadastro completo de cada colaborador, com dados e documentos sempre à mão.',
      tela: {
        slug: 'pessoas',
        altDesktop:
          'Tela Pessoas no computador: colaboradores agrupados por área, com horário de entrada e situação de cada um.',
        altCelular:
          'Tela Pessoas no celular: busca por nome ou cargo e lista por área com a situação de cada pessoa.',
      },
    },
    {
      etiqueta: '02 / 04',
      titulo: 'Admissão',
      descricao:
        'Envie um link ao candidato. Ele preenche os dados e envia os documentos, e você confere tudo em um só lugar.',
      tela: {
        slug: 'admissao',
        altDesktop:
          'Tela Admissões no computador: admissões abertas com cargo, empresa, data de início, situação e documentos pendentes.',
        altCelular:
          'Tela Admissões no celular: botão Nova admissão e lista de candidatos aguardando envio dos documentos.',
      },
    },
    {
      etiqueta: '03 / 04',
      titulo: 'Férias',
      descricao: 'Solicitações, aprovações e saldo, sem planilha.',
      tela: {
        slug: 'ferias',
        altDesktop:
          'Tela Ausências no computador: pedidos de férias e atestados para aceitar ou recusar e calendário do período.',
        altCelular:
          'Tela Ausências no celular: pedidos de férias e atestados com os botões Recusar e Aceitar.',
      },
    },
    {
      etiqueta: '04 / 04',
      titulo: 'Ponto',
      descricao:
        'Marcações, jornada, banco de horas e feriados, com as pendências sinalizadas.',
      tela: {
        slug: 'ponto',
        altDesktop:
          'Tela Ponto no computador: entradas do dia, atrasos, pendências, banco de horas da equipe e registros de hoje.',
        altCelular:
          'Tela Ponto no celular: resumo do dia e pendências de registro com os botões Lembrar e Ajustar.',
      },
    },
  ];
}
