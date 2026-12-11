import {
  ChangeDetectionStrategy,
  Component,
  ViewEncapsulation,
} from '@angular/core';

interface Passo {
  readonly titulo: string;
  readonly descricao: string;
}

@Component({
  selector: 'section[prax-como-funciona]',
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  templateUrl: './como-funciona.html',
  styleUrl: './como-funciona.scss',
  host: { class: 'section', id: 'como-funciona', 'aria-labelledby': 't-como' },
})
export class ComoFunciona {
  protected readonly passos: readonly Passo[] = [
    {
      titulo: 'Monte a sua base',
      descricao:
        'Cadastre a empresa e a equipe do RH. Cada pessoa entra com o seu perfil, de administrador ou analista, e enxerga só o que precisa.',
    },
    {
      titulo: 'Contrate sem papel',
      descricao:
        'Cadastre o candidato e gere um link. Ele preenche os próprios dados e anexa os documentos pelo celular ou computador, sem precisar ir ao escritório.',
    },
    {
      titulo: 'Confira e conclua',
      descricao:
        'Os documentos chegam organizados por candidato. Você confere, pede o que faltar e conclui a admissão.',
    },
    {
      titulo: 'Acompanhe o dia a dia',
      descricao:
        'Registre férias, ausências e marcações de ponto, e veja o que está pendente.',
    },
    {
      titulo: 'Seja avisado a tempo',
      descricao:
        'Documentos vencendo, prazos e pendências aparecem no painel antes de virarem problema, e o administrador pode enviar o resumo por e-mail.',
    },
    {
      titulo: 'Cresça no seu ritmo',
      descricao:
        'Quando precisar de folha de pagamento ou departamento pessoal, acrescente esses módulos à mesma conta, sem migrar nada.',
    },
  ];
}
