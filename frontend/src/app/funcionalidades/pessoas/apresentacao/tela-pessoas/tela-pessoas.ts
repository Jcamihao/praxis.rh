import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
} from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { contar } from '../../../../compartilhado/contar';
import { Avatar } from '../../../../compartilhado/avatar/avatar';
import { EsqueletoLista } from '../../../../compartilhado/esqueleto-lista/esqueleto-lista';
import { isoParaBr } from '../../../../compartilhado/data-br';
import { rotuloTipo } from '../../../../compartilhado/rotulos-documento';
import type { DiasVencendo } from '../../dominio/documentos-vencendo';
import {
  pilulaDoDocumento,
  type DocumentoVencendo,
} from '../../dominio/documentos-vencendo';
import { PilulaDp } from '../../../../compartilhado/pilula-status/pilula-status';
import {
  situacaoValida,
  type ContadoresPainel,
  type SituacaoFiltro,
} from '../../dominio/painel';
import { Viewport } from '../../../../compartilhado/viewport';
import { Icone } from '../../../../compartilhado/icone/icone';
import { SecaoPainel } from '../../../../compartilhado/secao-painel/secao-painel';
import { LinhaPessoa } from './linha-pessoa/linha-pessoa';
import { TelaPessoasService } from './tela-pessoas.service';
import { AvisoErro } from '../../../../compartilhado/aviso-erro/aviso-erro';

type OpcaoFiltro = {
  valor: SituacaoFiltro;
  rotulo: string;
  contador: keyof ContadoresPainel;
};

/** Pessoas (design "Pessoas"): busca, filtros com contadores, áreas e linhas expansíveis. */
@Component({
  selector: 'prax-tela-pessoas',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AvisoErro,
    Avatar,
    EsqueletoLista,
    Icone,
    LinhaPessoa,
    PilulaDp,
    RouterLink,
    SecaoPainel,
  ],
  providers: [TelaPessoasService],
  templateUrl: './tela-pessoas.html',
  styleUrl: './tela-pessoas.scss',
})
export class TelaPessoas {
  protected readonly servico = inject(TelaPessoasService);
  private readonly rota = inject(ActivatedRoute);
  private readonly viewport = inject(Viewport);

  protected readonly contar = contar;
  /** Prazos do filtro "Vencendo em" (mesmos valores de DIAS_VENCENDO do domínio). */
  protected readonly diasVencendo: readonly DiasVencendo[] = [15, 30, 60];
  protected readonly isoParaBr = isoParaBr;
  protected readonly rotuloTipo = rotuloTipo;
  protected readonly filtros: OpcaoFiltro[] = [
    { valor: 'TODOS', rotulo: 'Todos', contador: 'todos' },
    { valor: 'NA_EMPRESA', rotulo: 'Na empresa', contador: 'naEmpresa' },
    { valor: 'ATRASADO', rotulo: 'Atrasados', contador: 'atrasados' },
    { valor: 'AUSENTE', rotulo: 'Ausentes', contador: 'ausentes' },
    { valor: 'EM_FERIAS', rotulo: 'Em férias', contador: 'emFerias' },
  ];
  protected readonly resumo = computed(() => {
    const painel = this.servico.painel();
    if (!painel) return '';
    const base = `${contar(painel.contadores.todos, 'pessoa', 'pessoas')} em ${contar(painel.areas.length, 'área', 'áreas')}.`;
    // O kit Mobile termina na frase da contagem; o do desktop manda tocar num nome.
    return this.viewport.celular()
      ? base
      : `${base} Toque num nome para ver os detalhes.`;
  });

  constructor() {
    const situacao = situacaoValida(
      this.rota.snapshot.queryParamMap.get('situacao'),
    );
    // Vem do avatar da linha do tempo do Início: abre a pessoa na lista (só o id do vínculo vai na URL).
    const pessoa = this.rota.snapshot.queryParamMap.get('pessoa');
    void this.servico.iniciar(situacao, pessoa);
  }

  protected contadorDe(opcao: OpcaoFiltro): number | null {
    return this.servico.painel()?.contadores[opcao.contador] ?? null;
  }

  protected aoDigitar(evento: Event): void {
    this.servico.digitar((evento.target as HTMLInputElement).value);
  }

  /** Pílula do documento no prazo escolhido (o filtro sempre tem prazo quando a lista aparece). */
  protected pilulaDe(item: DocumentoVencendo) {
    return pilulaDoDocumento(item, this.servico.vencendoEm() ?? 30);
  }

  protected escolherVencendo(dias: DiasVencendo): void {
    void this.servico.filtrarVencendo(dias);
  }

  protected numeroSecao(indice: number): string {
    return String(indice + 1).padStart(2, '0');
  }
}
