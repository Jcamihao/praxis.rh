import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
} from '@angular/core';
import { isoParaBr } from '../../../../../../compartilhado/data-br';
import { Icone } from '../../../../../../compartilhado/icone/icone';
import { SecaoEditorial } from '../../../../../../compartilhado/secao-editorial/secao-editorial';
import { TelaPessoaDetalheService } from '../../tela-pessoa-detalhe.service';
import { VinculosPessoaService } from '../vinculos-pessoa.service';

/** 01 Vínculo atual: os dados do vínculo que o hero resume, a faixa de estabilidade e os atalhos de edição. */
@Component({
  selector: 'prax-bloco-vinculo-atual',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icone, SecaoEditorial],
  templateUrl: './bloco-vinculo-atual.html',
  styleUrl: './bloco-vinculo-atual.scss',
})
export class BlocoVinculoAtual {
  protected readonly servico = inject(TelaPessoaDetalheService);
  protected readonly leitura = inject(VinculosPessoaService);
  protected readonly vinculo = computed(() => this.servico.vinculoDoHero());
  protected readonly isoParaBr = isoParaBr;

  protected gestorDe(gestorVinculoId: string | null): string {
    if (!gestorVinculoId) return 'Sem gestor';
    return (
      this.servico.nomesVinculos().get(gestorVinculoId) ?? 'Gestor definido'
    );
  }
}
