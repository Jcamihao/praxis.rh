import { computed, inject, Injectable, signal } from '@angular/core';
import { SessaoStore } from '../../../auth/aplicacao/sessao.store';
import {
  NomesDasAdmissoes,
  type AdmissaoNomeada,
} from '../../aplicacao/nomes-das-admissoes';
import {
  contarPassosAtrasados,
  type ChecklistDto,
} from '../../dominio/checklist';
import { hojeIso } from '../../dominio/data-dp';
import type { EstatisticaFolha } from '../../../folha/apresentacao/cabecalho-folha/cabecalho-folha';
import { FluxoChecklists, type AvisoPasso } from '../fluxo-checklists';
import type { MarcacaoPasso } from '../bloco-checklist/bloco-checklist';

export type CartaoChecklist = {
  checklist: ChecklistDto;
  nome: string;
  subtitulo: string;
  atrasados: number;
};

const PESSOA_DESCONHECIDA = 'Pessoa';

/** DP6 Checklists: um cartão por admissão concluída, com os passos e o filtro "Só atrasados". */
@Injectable()
export class TelaDpChecklistsService {
  private readonly fluxo = inject(FluxoChecklists);
  private readonly nomesDasAdmissoes = inject(NomesDasAdmissoes);
  private readonly hoje = hojeIso();

  readonly ehAdmin = inject(SessaoStore).ehAdmin;
  readonly dataDeHoje = this.hoje;
  readonly carregando = this.fluxo.carregando;
  readonly erro = this.fluxo.erro;
  readonly ilegiveis = this.fluxo.ilegiveis;
  readonly ocupado = this.fluxo.ocupado;
  readonly confirmacao = this.fluxo.confirmacao;
  readonly aviso = computed<AvisoPasso | null>(() => this.fluxo.aviso());
  readonly soAtrasados = signal(false);

  private readonly nomes = signal<Map<string, AdmissaoNomeada> | null>(null);

  /** Sem o mapa de nomes os cartões mostram "Pessoa" no lugar. */
  readonly semNomes = computed(
    () => !this.carregando() && this.nomes() === null,
  );

  private readonly cartoes = computed<CartaoChecklist[]>(() =>
    this.fluxo
      .checklists()
      .map((checklist) => this.cartaoDe(checklist))
      .sort(
        (a, b) => b.atrasados - a.atrasados || a.nome.localeCompare(b.nome),
      ),
  );

  readonly total = computed(() => this.cartoes().length);
  readonly linhas = computed(() =>
    this.soAtrasados()
      ? this.cartoes().filter((cartao) => cartao.atrasados > 0)
      : this.cartoes(),
  );
  readonly estatisticas = computed<EstatisticaFolha[]>(() => [
    { valor: String(this.total()), rotulo: 'admissões com checklist' },
    {
      valor: String(this.cartoes().filter((c) => c.atrasados > 0).length),
      rotulo: 'com passo atrasado',
      destaque: true,
    },
  ]);

  async iniciar(): Promise<void> {
    const nomes = this.nomesDasAdmissoes.carregar().catch(() => null);
    await this.fluxo.carregar();
    this.nomes.set(await nomes);
  }

  alternarAtrasados(): void {
    this.soAtrasados.update((atual) => !atual);
  }

  marcar(pedido: MarcacaoPasso): Promise<void> {
    return this.fluxo.marcar(pedido.checklistId, pedido.codigo, pedido.feito);
  }

  private cartaoDe(checklist: ChecklistDto): CartaoChecklist {
    const admissao = this.nomes()?.get(checklist.eventoId);
    return {
      checklist,
      nome: admissao?.pessoaNome ?? PESSOA_DESCONHECIDA,
      subtitulo: admissao
        ? [admissao.cargo, admissao.empresaNome].filter(Boolean).join(' · ')
        : '',
      atrasados: contarPassosAtrasados(checklist.passos, this.hoje),
    };
  }
}
