import {
  ChangeDetectionStrategy,
  Component,
  ViewEncapsulation,
} from '@angular/core';

interface Pergunta {
  readonly pergunta: string;
  readonly resposta: string;
}

@Component({
  selector: 'section[prax-perguntas]',
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  templateUrl: './perguntas.html',
  styleUrl: './perguntas.scss',
  host: { class: 'section', id: 'perguntas', 'aria-labelledby': 't-faq' },
})
export class Perguntas {
  protected readonly perguntas: readonly Pergunta[] = [
    {
      pergunta: 'Preciso instalar algo?',
      resposta: 'Não. O Praxis RH funciona no navegador.',
    },
    {
      pergunta: 'Como contrato?',
      resposta:
        'Peça uma demonstração. Depois da conversa, a gente abre a sua conta.',
    },
    {
      pergunta: 'Posso contratar só o que preciso?',
      resposta:
        'Sim. O Essencial é a base, e Folha e DP entram como adicionais.',
    },
  ];
}
