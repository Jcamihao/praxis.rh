import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { isoParaBr } from '../../../../../compartilhado/data-br';
import { Icone } from '../../../../../compartilhado/icone/icone';
import { SecaoEditorial } from '../../../../../compartilhado/secao-editorial/secao-editorial';
import {
  rotuloStatus,
  type StatusAdmissao,
} from '../../../../admissoes/dominio/status-admissao';
import { TelaPessoaDetalheService } from '../tela-pessoa-detalhe.service';

/** Aba Admissões ligadas: uma linha por admissão (empresa do vínculo, cargo, início, situação) e o botão Abrir. */
@Component({
  selector: 'prax-secao-admissoes',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icone, RouterLink, SecaoEditorial],
  templateUrl: './secao-admissoes.html',
  styleUrl: './secao-admissoes.scss',
})
export class SecaoAdmissoes {
  protected readonly servico = inject(TelaPessoaDetalheService);

  /** A admissão só traz o cargo; a empresa vem do vínculo ligado a ela. */
  protected readonly linhas = computed(() => {
    const d = this.servico.detalhe();
    if (!d) return [];
    const empresaDe = this.servico.nomeEmpresa();
    return d.admissoes.map((a) => {
      const vinculo = d.vinculos.find((v) => v.admissaoId === a.id);
      return {
        id: a.id,
        status: a.status,
        rotuloStatus: rotuloStatus(a.status as StatusAdmissao),
        empresa: vinculo ? empresaDe(vinculo.empresaClienteId) : null,
        cargo: a.cargo,
        inicio: isoParaBr(a.dataInicio),
      };
    });
  });
}
