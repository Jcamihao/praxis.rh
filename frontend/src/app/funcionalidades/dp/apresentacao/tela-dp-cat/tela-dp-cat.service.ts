import { computed, inject, Injectable, signal } from '@angular/core';
import type { OpcaoChip } from '../../../../compartilhado/chips-escolha/chips-escolha';
import { isoParaBr } from '../../../../compartilhado/data-br';
import { mensagemDeErro } from '../../../../compartilhado/mensagem-erro';
import type { ErroApi } from '../../../../nucleo/http/erro-api';
import { ListarAfastamentosUseCase } from '../../aplicacao/afastamentos.use-cases';
import {
  EnviarCatUseCase,
  ListarCatsUseCase,
  RegistrarCatUseCase,
} from '../../aplicacao/cats.use-cases';
import {
  PessoasDoDp,
  type MapaPessoasDoDp,
} from '../../aplicacao/pessoas-do-dp';
import type { AfastamentoDto } from '../../dominio/afastamento';
import {
  ocorrenciaDaCat,
  ROTULOS_TIPO_CAT,
  rotuloEstadoCat,
  type CatDto,
  type TipoCat,
} from '../../dominio/cat';
import { brParaIsoDataHora, hojeIso } from '../../dominio/data-dp';
import type { FormularioCat } from '../../dominio/formularios/formulario-cat';
import {
  urgenciaDoPrazo,
  type UrgenciaPrazo,
} from '../../dominio/urgencia-prazo';
import { avisoDeFalhaGravacao, type AvisoModalDp } from '../aviso-modal-dp';
import { opcoesDePessoas, type OpcaoPessoaDp } from '../opcoes-pessoa-dp';

export type AbaCat = 'abertas' | 'enviadas';

export type LinhaCat = {
  id: string;
  nome: string;
  cargo: string;
  tipo: string;
  ocorrencia: string;
  enviada: boolean;
  rotuloPrazo: string;
  prazo: string;
  urgencia: UrgenciaPrazo | null;
  rotuloEstado: string;
};

export type OpcaoAfastamentoCat = {
  id: string;
  vinculoId: string;
  rotulo: string;
};

const PESSOA_DESCONHECIDA = 'Pessoa';
const FALHA_CARREGAR = 'Não foi possível carregar as CAT.';
const FALHA_REGISTRAR = 'Não deu para registrar. Tente de novo.';
const FALHA_ENVIAR = 'Não deu para marcar como enviada. Tente de novo.';
const CONFLITO = 409;

/** DP4 CAT: lista com filtro Em aberto/Enviadas, registrar e marcar como enviada. O praxis.rh só registra; quem envia ao governo é a pessoa. */
@Injectable()
export class TelaDpCatService {
  private readonly listar = inject(ListarCatsUseCase);
  private readonly registrar = inject(RegistrarCatUseCase);
  private readonly enviar = inject(EnviarCatUseCase);
  private readonly listarAfastamentos = inject(ListarAfastamentosUseCase);
  private readonly pessoasDoDp = inject(PessoasDoDp);
  private readonly hoje = hojeIso();

  readonly carregando = signal(true);
  readonly erro = signal<string | null>(null);
  readonly aba = signal<AbaCat>('abertas');
  readonly aviso = signal<string | null>(null);
  readonly ilegiveis = signal(0);
  readonly modalAberto = signal(false);
  readonly salvando = signal(false);
  readonly avisoModal = signal<AvisoModalDp | null>(null);
  /** CAT que o modal "Marcar como enviada" está confirmando. */
  readonly paraEnviar = signal<LinhaCat | null>(null);
  readonly dataDoRegistro = isoParaBr(this.hoje);

  private readonly pessoas = signal<MapaPessoasDoDp | null>(null);
  private readonly afastamentos = signal<AfastamentoDto[]>([]);
  private readonly itens = signal<CatDto[]>([]);

  /** Sem o mapa de pessoas a lista mostra "Pessoa" no lugar dos nomes e não dá para registrar. */
  readonly semNomes = computed(
    () => !this.carregando() && this.pessoas() === null,
  );
  readonly opcoesPessoa = computed<OpcaoPessoaDp[]>(() =>
    opcoesDePessoas(this.pessoas()),
  );
  readonly opcoesAfastamento = computed<OpcaoAfastamentoCat[]>(() =>
    this.afastamentos().map((afastamento) => ({
      id: afastamento.id,
      vinculoId: afastamento.vinculoId,
      rotulo: afastamento.fim
        ? `${isoParaBr(afastamento.inicio)} a ${isoParaBr(afastamento.fim)}`
        : `desde ${isoParaBr(afastamento.inicio)}`,
    })),
  );

  readonly total = computed(() => this.itens().length);
  /** Em aberto: o prazo mais vencido primeiro. */
  private readonly abertas = computed(() =>
    this.itens()
      .filter((cat) => cat.enviadoEm === null)
      .sort((a, b) => a.prazoEnvio.localeCompare(b.prazoEnvio))
      .map((cat) => this.linhaDe(cat)),
  );
  /** Enviadas: a mais recente primeiro. */
  private readonly enviadas = computed(() =>
    this.itens()
      .filter((cat) => cat.enviadoEm !== null)
      .sort((a, b) => (b.enviadoEm ?? '').localeCompare(a.enviadoEm ?? ''))
      .map((cat) => this.linhaDe(cat)),
  );
  readonly opcoesAba = computed<OpcaoChip[]>(() => [
    { valor: 'abertas', rotulo: `Em aberto (${this.abertas().length})` },
    { valor: 'enviadas', rotulo: `Enviadas (${this.enviadas().length})` },
  ]);
  readonly linhas = computed(() =>
    this.aba() === 'abertas' ? this.abertas() : this.enviadas(),
  );

  async iniciar(): Promise<void> {
    this.carregando.set(true);
    this.erro.set(null);
    try {
      const [lista, pessoas, afastamentos] = await Promise.all([
        this.listar.executar(),
        this.pessoasDoDp.carregar().catch(() => null),
        this.listarAfastamentos.executar({}).catch(() => null),
      ]);
      this.pessoas.set(pessoas);
      this.afastamentos.set(afastamentos?.itens ?? []);
      this.itens.set(lista.itens);
      this.ilegiveis.set(lista.ilegiveis);
    } catch (falha) {
      this.erro.set(mensagemDeErro(falha, FALHA_CARREGAR));
    } finally {
      this.carregando.set(false);
    }
  }

  escolherAba(valor: string): void {
    this.aba.set(valor as AbaCat);
  }

  abrirModal(): void {
    this.avisoModal.set(null);
    this.modalAberto.set(true);
  }

  abrirEnvio(id: string): void {
    const cat = this.itens().find((item) => item.id === id);
    if (!cat) return;
    this.avisoModal.set(null);
    this.paraEnviar.set(this.linhaDe(cat));
  }

  /** Fechar depois de resultado desconhecido relê a lista: a gravação pode ter acontecido. */
  fecharModal(): void {
    const desconhecido = this.avisoModal()?.desconhecido === true;
    this.modalAberto.set(false);
    this.paraEnviar.set(null);
    if (desconhecido) void this.atualizarLista();
  }

  /** O recibo do servidor entra na lista; a confirmação não depende de recarregar. */
  async registrarCat(formulario: FormularioCat): Promise<void> {
    const ocorridoEm = brParaIsoDataHora(formulario.dataHora);
    if (ocorridoEm === null) return;
    this.salvando.set(true);
    this.avisoModal.set(null);
    try {
      const recibo = await this.registrar.executar({
        vinculoId: formulario.vinculoId,
        ocorridoEm,
        tipo: formulario.tipo as TipoCat,
        natureza: formulario.natureza.trim(),
        ...(formulario.afastamentoId
          ? { afastamentoId: formulario.afastamentoId }
          : {}),
      });
      this.itens.update((atual) => [recibo, ...atual]);
      this.aba.set('abertas');
      this.modalAberto.set(false);
      this.aviso.set('CAT registrada.');
    } catch (falha) {
      this.avisoModal.set(avisoDeFalhaGravacao(falha, FALHA_REGISTRAR));
    } finally {
      this.salvando.set(false);
    }
  }

  async confirmarEnvio(): Promise<void> {
    const linha = this.paraEnviar();
    if (!linha) return;
    this.salvando.set(true);
    this.avisoModal.set(null);
    try {
      const recibo = await this.enviar.executar(linha.id);
      this.itens.update((atual) =>
        atual.map((cat) => (cat.id === recibo.id ? recibo : cat)),
      );
      this.paraEnviar.set(null);
      this.aviso.set('CAT marcada como enviada.');
    } catch (falha) {
      this.avisoModal.set(avisoDeFalhaGravacao(falha, FALHA_ENVIAR));
      if ((falha as Partial<ErroApi> | null)?.status === CONFLITO) {
        void this.atualizarLista();
      }
    } finally {
      this.salvando.set(false);
    }
  }

  /** Releitura silenciosa: falha aqui não vira erro de tela. */
  private async atualizarLista(): Promise<void> {
    try {
      const lista = await this.listar.executar();
      this.itens.set(lista.itens);
      this.ilegiveis.set(lista.ilegiveis);
    } catch {
      // a lista que a tela já mostra continua valendo
    }
  }

  private linhaDe(cat: CatDto): LinhaCat {
    const pessoa = this.pessoas()?.porVinculo.get(cat.vinculoId);
    const enviada = cat.enviadoEm !== null;
    return {
      id: cat.id,
      nome: pessoa?.nome ?? PESSOA_DESCONHECIDA,
      cargo: pessoa?.cargo ?? '',
      tipo: ROTULOS_TIPO_CAT[cat.tipo],
      ocorrencia: ocorrenciaDaCat(cat.ocorridoEm),
      enviada,
      rotuloPrazo: enviada ? 'Enviada' : 'Prazo',
      prazo: enviada
        ? `em ${isoParaBr(cat.enviadoEm ?? '')}`
        : `Envie até ${isoParaBr(cat.prazoEnvio)}`,
      urgencia: enviada ? null : urgenciaDoPrazo(cat.prazoEnvio, this.hoje),
      rotuloEstado: rotuloEstadoCat(cat),
    };
  }
}
