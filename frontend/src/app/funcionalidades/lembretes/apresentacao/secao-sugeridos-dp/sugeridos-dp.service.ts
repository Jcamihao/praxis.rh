import { computed, inject, Injectable, signal } from '@angular/core';
import { isoParaBr } from '../../../../compartilhado/data-br';
import { mensagemDeErro } from '../../../../compartilhado/mensagem-erro';
import {
  PessoasDoDp,
  type MapaPessoasDoDp,
} from '../../../dp/aplicacao/pessoas-do-dp';
import {
  AceitarPendenciaDpUseCase,
  DispensarPendenciaDpUseCase,
  ListarPendenciasDpUseCase,
} from '../../../dp/aplicacao/pendencias-dp.use-cases';
import { hojeIso } from '../../../dp/dominio/data-dp';
import {
  destinoDaPendencia,
  type DestinoPendencia,
} from '../../../dp/dominio/destino-pendencia';
import {
  ESTADOS_PENDENCIA,
  ROTULOS_ESTADO_PENDENCIA,
  ROTULOS_ORIGEM,
  type EstadoPendencia,
  type OrigemPendencia,
  type PendenciaDto,
} from '../../../dp/dominio/pendencia';
import { avisoDeFalhaGravacao } from '../../../dp/apresentacao/aviso-modal-dp';

export type CartaoSugerido = {
  id: string;
  origem: OrigemPendencia;
  rotuloOrigem: string;
  quem: string | null;
  titulo: string;
  quando: string;
  estado: EstadoPendencia;
  rotuloEstado: string;
  destino: DestinoPendencia | null;
  podeAceitar: boolean;
  podeDispensar: boolean;
  /** Resultado desconhecido: sem repetir a ação; só conferir a lista. */
  incerto: boolean;
};

export type FalhaSugerido = { texto: string; desconhecido: boolean };

type OpcoesDecisao = { textoIncerto?: string; recarregarSeIncerto?: boolean };

const FALHA_CARREGAR =
  'Não deu para carregar as sugestões do DP. Tente de novo.';
const FALHA_ACEITAR = 'Não deu para aceitar. Tente de novo.';
const FALHA_DISPENSAR = 'Não deu para dispensar. Tente de novo.';
const FALHA_ACEITAR_INCERTO =
  'Não confirmamos o aceite. Atualizamos a lista com o que está salvo.';
const ORDEM_ESTADOS = new Map(ESTADOS_PENDENCIA.map((e, i) => [e, i]));

/** Estado do bloco "Sugeridos" da tela Lembretes. O recibo do servidor atualiza o cartão; a confirmação não depende de recarregar. */
@Injectable()
export class SugeridosDpService {
  private readonly listar = inject(ListarPendenciasDpUseCase);
  private readonly aceitarCaso = inject(AceitarPendenciaDpUseCase);
  private readonly dispensarCaso = inject(DispensarPendenciaDpUseCase);
  private readonly pessoasDoDp = inject(PessoasDoDp);
  private readonly hoje = hojeIso();

  readonly carregando = signal(true);
  readonly erro = signal<string | null>(null);
  readonly aviso = signal<string | null>(null);
  readonly falha = signal<FalhaSugerido | null>(null);
  readonly ocupado = signal<string | null>(null);
  readonly mostrarDecididas = signal(false);
  /** Linhas com título ilegível que o servidor deixou fora da lista (U12a). */
  readonly ilegiveis = signal(0);

  /** Aviso discreto sobre as sugestões ilegíveis; null quando não houve nenhuma. */
  readonly avisoIlegiveis = computed(() => {
    const n = this.ilegiveis();
    if (n <= 0) return null;
    return n === 1
      ? '1 sugestão chegou ilegível e ficou fora da lista.'
      : `${n} sugestões chegaram ilegíveis e ficaram fora da lista.`;
  });

  private readonly itens = signal<PendenciaDto[]>([]);
  private readonly pessoas = signal<MapaPessoasDoDp | null>(null);
  private readonly incertos = signal<ReadonlySet<string>>(new Set());

  private readonly todos = computed<CartaoSugerido[]>(() =>
    [...this.itens()]
      .sort(
        (a, b) =>
          (ORDEM_ESTADOS.get(a.estado) ?? 0) -
            (ORDEM_ESTADOS.get(b.estado) ?? 0) ||
          a.venceEm.localeCompare(b.venceEm),
      )
      .map((item) => this.cartaoDe(item)),
  );
  readonly sugeridas = computed(() =>
    this.todos().filter((c) => c.estado === 'SUGERIDA'),
  );
  readonly decididas = computed(() =>
    this.todos().filter((c) => c.estado !== 'SUGERIDA'),
  );
  readonly visiveis = computed(() =>
    this.mostrarDecididas() ? this.todos() : this.sugeridas(),
  );

  async iniciar(): Promise<void> {
    this.carregando.set(true);
    this.erro.set(null);
    this.incertos.set(new Set());
    try {
      const listas = await Promise.all(
        ESTADOS_PENDENCIA.map((estado) => this.listar.executar(estado)),
      );
      this.itens.set(listas.flatMap((lista) => lista.itens));
      this.ilegiveis.set(listas.reduce((soma, l) => soma + l.ilegiveis, 0));
      void this.carregarNomes();
    } catch (falha) {
      this.erro.set(mensagemDeErro(falha, FALHA_CARREGAR));
    } finally {
      this.carregando.set(false);
    }
  }

  alternarDecididas(): void {
    this.mostrarDecididas.update((aberto) => !aberto);
  }

  /** Devolve true quando o servidor confirmou (a tela de Lembretes recarrega a lista, pois nasceu um lembrete). */
  async aceitar(id: string): Promise<boolean> {
    return this.decidir(
      id,
      FALHA_ACEITAR,
      'Lembrete aceito.',
      async () => {
        const recibo = await this.aceitarCaso.executar(id);
        this.atualizarItem(id, {
          estado: recibo.estado,
          lembreteId: recibo.lembrete.id,
        });
      },
      { textoIncerto: FALHA_ACEITAR_INCERTO, recarregarSeIncerto: true },
    );
  }

  async dispensar(id: string): Promise<boolean> {
    return this.decidir(
      id,
      FALHA_DISPENSAR,
      'Lembrete dispensado.',
      async () => {
        const recibo = await this.dispensarCaso.executar(id);
        this.atualizarItem(id, {
          estado: recibo.estado,
          decididoEm: recibo.decididoEm,
        });
      },
    );
  }

  private async decidir(
    id: string,
    padrao: string,
    sucesso: string,
    gravar: () => Promise<void>,
    opcoes: OpcoesDecisao = {},
  ): Promise<boolean> {
    if (this.ocupado()) return false;
    this.ocupado.set(id);
    this.aviso.set(null);
    this.falha.set(null);
    try {
      await gravar();
      this.aviso.set(sucesso);
      return true;
    } catch (erro) {
      const aviso = avisoDeFalhaGravacao(erro, padrao);
      // Aceite com resultado desconhecido: a lista recarregada mostra o que de fato ficou salvo.
      if (
        aviso.desconhecido &&
        opcoes.recarregarSeIncerto &&
        opcoes.textoIncerto
      ) {
        this.falha.set({ texto: opcoes.textoIncerto, desconhecido: false });
        void this.iniciar();
        return false;
      }
      this.falha.set({ texto: aviso.titulo, desconhecido: aviso.desconhecido });
      if (aviso.desconhecido)
        this.incertos.update((atual) => new Set(atual).add(id));
      return false;
    } finally {
      this.ocupado.set(null);
    }
  }

  private atualizarItem(id: string, mudanca: Partial<PendenciaDto>): void {
    this.itens.update((atual) =>
      atual.map((item) => (item.id === id ? { ...item, ...mudanca } : item)),
    );
  }

  private async carregarNomes(): Promise<void> {
    if (!this.itens().some((i) => i.vinculoId || i.pessoaId)) return;
    this.pessoas.set(await this.pessoasDoDp.carregar().catch(() => null));
  }

  private nomeDe(item: PendenciaDto): string | null {
    const mapa = this.pessoas();
    if (!mapa) return null;
    if (item.vinculoId) {
      const achada = mapa.porVinculo.get(item.vinculoId);
      if (achada) return achada.nome;
    }
    if (!item.pessoaId) return null;
    for (const pessoa of mapa.porVinculo.values())
      if (pessoa.pessoaId === item.pessoaId) return pessoa.nome;
    return null;
  }

  private cartaoDe(item: PendenciaDto): CartaoSugerido {
    const incerto = this.incertos().has(item.id);
    return {
      id: item.id,
      origem: item.origem,
      rotuloOrigem: ROTULOS_ORIGEM[item.origem],
      quem: this.nomeDe(item),
      titulo: item.titulo,
      quando: this.quandoDe(item.venceEm),
      estado: item.estado,
      rotuloEstado: ROTULOS_ESTADO_PENDENCIA[item.estado],
      destino: item.estado === 'RESOLVIDA' ? null : destinoDaPendencia(item),
      podeAceitar:
        !incerto &&
        (item.estado === 'SUGERIDA' || item.estado === 'DISPENSADA'),
      podeDispensar:
        !incerto && (item.estado === 'SUGERIDA' || item.estado === 'ACEITA'),
      incerto,
    };
  }

  private quandoDe(venceEm: string): string {
    const dia = venceEm.slice(0, 10);
    return `${dia < this.hoje ? 'Era até' : 'Até'} ${isoParaBr(dia)}`;
  }
}
