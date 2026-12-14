import { computed, inject, Injectable, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import type { OpcaoChip } from '../../../../compartilhado/chips-escolha/chips-escolha';
import { brParaIso, isoParaBr } from '../../../../compartilhado/data-br';
import { mensagemDeErro } from '../../../../compartilhado/mensagem-erro';
import {
  ListarAsosUseCase,
  RegistrarAsoUseCase,
} from '../../aplicacao/asos.use-cases';
import {
  PessoasDoDp,
  type MapaPessoasDoDp,
} from '../../aplicacao/pessoas-do-dp';
import {
  JANELAS_ASO,
  ROTULOS_CAUSA_ADIAMENTO,
  ROTULOS_RESULTADO_ASO,
  ROTULOS_TIPO_ASO,
  TIPOS_ASO,
  type AsoListaItem,
  type JanelaAso,
  type ResultadoAso,
  type TipoAso,
} from '../../dominio/aso';
import { diasEntre, hojeIso } from '../../dominio/data-dp';
import type { FormularioAso } from '../../dominio/formularios/formulario-aso';
import {
  urgenciaDoVencimento,
  type UrgenciaPrazo,
} from '../../dominio/urgencia-prazo';
import { avisoDeFalhaGravacao, type AvisoModalDp } from '../aviso-modal-dp';
import { opcoesDePessoas, type OpcaoPessoaDp } from '../opcoes-pessoa-dp';

export type FiltroTipoAso = 'todos' | TipoAso;
export type FiltroJanelaAso = 'todas' | JanelaAso;

export type LinhaAso = {
  id: string;
  nome: string;
  cargo: string;
  tipo: string;
  tipoAso: TipoAso;
  realizadaEm: string;
  validade: string;
  adiamento: string;
  urgencia: UrgenciaPrazo | null;
  resultado: ResultadoAso;
  rotuloResultado: string;
  /** Dias até o vencimento; null quando o servidor não calculou. */
  diasParaVencer: number | null;
};

const PESSOA_DESCONHECIDA = 'Pessoa';
const SEM_VALOR = '—';
const FALHA_CARREGAR = 'Não foi possível carregar os ASO.';
const FALHA_REGISTRAR = 'Não deu para registrar. Tente de novo.';
const SEM_DERIVACAO = {
  venceEm: null,
  adiadoPara: null,
  causaAdiamento: null,
} as const;

/** DP3 ASO: lista com filtros no cliente (tipo e janela de vencimento) e o modal de registrar. */
@Injectable()
export class TelaDpAsosService {
  private readonly rota = inject(ActivatedRoute);
  private readonly listar = inject(ListarAsosUseCase);
  private readonly registrar = inject(RegistrarAsoUseCase);
  private readonly pessoasDoDp = inject(PessoasDoDp);
  private readonly hoje = hojeIso();

  readonly carregando = signal(true);
  readonly erro = signal<string | null>(null);
  readonly tipo = signal<FiltroTipoAso>('todos');
  readonly janela = signal<FiltroJanelaAso>('todas');
  readonly aviso = signal<string | null>(null);
  readonly modalAberto = signal(false);
  readonly salvando = signal(false);
  readonly avisoModal = signal<AvisoModalDp | null>(null);
  readonly ilegiveis = signal(0);
  /** Pessoa que o Painel pediu (?novo=vinculoId): o modal abre com ela escolhida. */
  readonly formularioInicial = signal<Partial<FormularioAso> | null>(null);

  private readonly pessoas = signal<MapaPessoasDoDp | null>(null);
  private readonly itens = signal<AsoListaItem[]>([]);

  /** Sem o mapa de pessoas a lista mostra "Pessoa" no lugar dos nomes e não dá para registrar. */
  readonly semNomes = computed(
    () => !this.carregando() && this.pessoas() === null,
  );
  readonly opcoesPessoa = computed<OpcaoPessoaDp[]>(() =>
    opcoesDePessoas(this.pessoas()),
  );
  readonly opcoesTipo: OpcaoChip[] = [
    { valor: 'todos', rotulo: 'Todos' },
    ...TIPOS_ASO.map((valor) => ({ valor, rotulo: ROTULOS_TIPO_ASO[valor] })),
  ];
  readonly opcoesJanela: OpcaoChip[] = [
    { valor: 'todas', rotulo: 'Todas' },
    ...JANELAS_ASO.map((valor) => ({ valor, rotulo: `${valor} dias` })),
  ];

  private readonly todas = computed<LinhaAso[]>(() =>
    [...this.itens()]
      .sort((a, b) => b.realizadaEm.localeCompare(a.realizadaEm))
      .map((item) => this.linhaDe(item)),
  );
  readonly total = computed(() => this.todas().length);
  readonly linhas = computed(() =>
    this.todas().filter(
      (linha) => this.dentroDoTipo(linha) && this.dentroDaJanela(linha),
    ),
  );

  async iniciar(): Promise<void> {
    this.carregando.set(true);
    this.erro.set(null);
    try {
      const [lista, pessoas] = await Promise.all([
        this.listar.executar({}),
        this.pessoasDoDp.carregar().catch(() => null),
      ]);
      this.pessoas.set(pessoas);
      this.itens.set(lista.itens);
      this.ilegiveis.set(lista.ilegiveis);
      this.abrirSeVeioDoPainel();
    } catch (falha) {
      this.erro.set(mensagemDeErro(falha, FALHA_CARREGAR));
    } finally {
      this.carregando.set(false);
    }
  }

  escolherTipo(valor: string): void {
    this.tipo.set(valor as FiltroTipoAso);
  }

  escolherJanela(valor: string): void {
    this.janela.set(valor as FiltroJanelaAso);
  }

  abrirModal(): void {
    this.avisoModal.set(null);
    this.modalAberto.set(true);
  }

  /** Fechar depois de resultado desconhecido relê a lista: a gravação pode ter acontecido. */
  fecharModal(): void {
    const desconhecido = this.avisoModal()?.desconhecido === true;
    this.modalAberto.set(false);
    this.formularioInicial.set(null);
    if (desconhecido) void this.atualizarLista();
  }

  /** O recibo do servidor entra na lista; a confirmação não depende de recarregar. */
  async registrarAso(formulario: FormularioAso): Promise<void> {
    const realizadaEm = brParaIso(formulario.realizadaEm);
    if (realizadaEm === null) return;
    this.salvando.set(true);
    this.avisoModal.set(null);
    try {
      const recibo = await this.registrar.executar({
        vinculoId: formulario.vinculoId,
        tipo: formulario.tipo as TipoAso,
        realizadaEm,
        resultado: formulario.resultado as ResultadoAso,
        emissor: formulario.emissor.trim(),
        ...(formulario.observacao.trim()
          ? { observacao: formulario.observacao.trim() }
          : {}),
      });
      this.itens.update((atual) => [
        { ...recibo, derive: SEM_DERIVACAO },
        ...atual,
      ]);
      this.fecharModal();
      this.aviso.set('ASO registrado.');
    } catch (falha) {
      this.avisoModal.set(avisoDeFalhaGravacao(falha, FALHA_REGISTRAR));
    } finally {
      this.salvando.set(false);
    }
  }

  private abrirSeVeioDoPainel(): void {
    const vinculoId = this.rota.snapshot.queryParamMap.get('novo');
    if (!vinculoId || !this.pessoas()?.porVinculo.has(vinculoId)) return;
    this.formularioInicial.set({ vinculoId });
    this.abrirModal();
  }

  private dentroDoTipo(linha: LinhaAso): boolean {
    return this.tipo() === 'todos' || this.tipo() === linha.tipoAso;
  }

  private dentroDaJanela(linha: LinhaAso): boolean {
    const janela = this.janela();
    if (janela === 'todas') return true;
    return (
      linha.diasParaVencer !== null && linha.diasParaVencer <= Number(janela)
    );
  }

  /** Releitura silenciosa: falha aqui não vira erro de tela. */
  private async atualizarLista(): Promise<void> {
    try {
      const lista = await this.listar.executar({});
      this.itens.set(lista.itens);
      this.ilegiveis.set(lista.ilegiveis);
    } catch {
      // a lista que a tela já mostra continua valendo
    }
  }

  private linhaDe(item: AsoListaItem): LinhaAso {
    const pessoa = this.pessoas()?.porVinculo.get(item.vinculoId);
    const { venceEm, adiadoPara, causaAdiamento } = item.derive;
    return {
      id: item.id,
      nome: pessoa?.nome ?? PESSOA_DESCONHECIDA,
      cargo: pessoa?.cargo ?? '',
      tipo: ROTULOS_TIPO_ASO[item.tipo],
      tipoAso: item.tipo,
      realizadaEm: isoParaBr(item.realizadaEm),
      validade: venceEm ? isoParaBr(venceEm) : SEM_VALOR,
      adiamento:
        adiadoPara && causaAdiamento
          ? `Adiado para ${isoParaBr(adiadoPara)} por ${ROTULOS_CAUSA_ADIAMENTO[causaAdiamento].toLowerCase()}.`
          : '',
      urgencia: venceEm ? urgenciaDoVencimento(venceEm, this.hoje) : null,
      resultado: item.resultado,
      rotuloResultado: ROTULOS_RESULTADO_ASO[item.resultado],
      diasParaVencer: venceEm ? diasEntre(this.hoje, venceEm) : null,
    };
  }
}
