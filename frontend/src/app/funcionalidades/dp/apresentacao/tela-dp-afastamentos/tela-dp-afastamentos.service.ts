import { computed, inject, Injectable, signal } from '@angular/core';
import { brParaIso, isoParaBr } from '../../../../compartilhado/data-br';
import { mensagemDeErro } from '../../../../compartilhado/mensagem-erro';
import {
  ListarAfastamentosUseCase,
  RegistrarAfastamentoUseCase,
} from '../../aplicacao/afastamentos.use-cases';
import {
  PessoasDoDp,
  type MapaPessoasDoDp,
} from '../../aplicacao/pessoas-do-dp';
import {
  ROTULOS_ESPECIE,
  type AfastamentoDto,
  type EspecieAfastamento,
} from '../../dominio/afastamento';
import { hojeIso } from '../../dominio/data-dp';
import type { FormularioAfastamento } from '../../dominio/formularios/formulario-afastamento';
import {
  urgenciaDoPrazo,
  type UrgenciaPrazo,
} from '../../dominio/urgencia-prazo';
import { avisoDeFalhaAfastamento, type AvisoModalDp } from '../aviso-modal-dp';
import type { OpcaoChip } from '../../../../compartilhado/chips-escolha/chips-escolha';
import type { OpcaoPessoaDp } from './dialogo-novo-afastamento/dialogo-novo-afastamento';

export type AbaAfastamentos = 'todos' | 'abertos' | 'fechados';

export type LinhaAfastamento = {
  id: string;
  vinculoId: string;
  nome: string;
  cargo: string;
  especie: string;
  inicio: string;
  fim: string;
  aberto: boolean;
  prazo: UrgenciaPrazo | null;
  alertaCat: boolean;
};

const TODAS = 'todas';
const PESSOA_DESCONHECIDA = 'Pessoa';
const FALHA_CARREGAR = 'Não foi possível carregar os afastamentos.';
const FALHA_REGISTRAR = 'Não deu para registrar. Tente de novo.';

/** DP2 Afastamentos: uma lista, filtros no cliente (aba e pessoa) e o modal de novo afastamento. */
@Injectable()
export class TelaDpAfastamentosService {
  private readonly listar = inject(ListarAfastamentosUseCase);
  private readonly registrar = inject(RegistrarAfastamentoUseCase);
  private readonly pessoasDoDp = inject(PessoasDoDp);
  private readonly hoje = hojeIso();

  readonly carregando = signal(true);
  readonly erro = signal<string | null>(null);
  readonly aba = signal<AbaAfastamentos>('todos');
  readonly pessoaFiltro = signal(TODAS);
  readonly aviso = signal<string | null>(null);
  readonly modalAberto = signal(false);
  readonly salvando = signal(false);
  readonly avisoModal = signal<AvisoModalDp | null>(null);

  private readonly pessoas = signal<MapaPessoasDoDp | null>(null);
  private readonly itens = signal<AfastamentoDto[]>([]);
  readonly ilegiveis = signal(0);
  /** Sem o mapa de pessoas a lista mostra "Pessoa" no lugar dos nomes; a tela avisa. */
  readonly semNomes = computed(
    () => !this.carregando() && this.pessoas() === null,
  );

  private readonly todas = computed<LinhaAfastamento[]>(() =>
    [...this.itens()]
      .sort((a, b) => b.inicio.localeCompare(a.inicio))
      .map((item) => this.linhaDe(item)),
  );

  readonly contagens = computed<Record<AbaAfastamentos, number>>(() => ({
    todos: this.todas().length,
    abertos: this.todas().filter((l) => l.aberto).length,
    fechados: this.todas().filter((l) => !l.aberto).length,
  }));

  readonly linhas = computed(() =>
    this.todas().filter((linha) => {
      const dentroDaAba =
        this.aba() === 'todos' || (this.aba() === 'abertos') === linha.aberto;
      const dentroDaPessoa =
        this.pessoaFiltro() === TODAS ||
        this.pessoaFiltro() === linha.vinculoId;
      return dentroDaAba && dentroDaPessoa;
    }),
  );

  readonly opcoesPessoa = computed<OpcaoChip[]>(() => {
    const vistos = new Map<string, string>();
    for (const linha of this.todas()) vistos.set(linha.vinculoId, linha.nome);
    const pessoas = [...vistos].map(([valor, rotulo]) => ({ valor, rotulo }));
    pessoas.sort((a, b) => a.rotulo.localeCompare(b.rotulo));
    return [{ valor: TODAS, rotulo: 'Todas' }, ...pessoas];
  });

  readonly opcoesNovoAfastamento = computed<OpcaoPessoaDp[]>(() => {
    const mapa = this.pessoas();
    if (!mapa) return [];
    return [...mapa.porVinculo]
      .map(([vinculoId, pessoa]) => ({
        vinculoId,
        rotulo: `${pessoa.nome} · ${pessoa.cargo} · ${mapa.nomeDaEmpresa.get(pessoa.empresaClienteId) ?? ''}`,
      }))
      .sort((a, b) => a.rotulo.localeCompare(b.rotulo));
  });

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
    } catch (falha) {
      this.erro.set(mensagemDeErro(falha, FALHA_CARREGAR));
    } finally {
      this.carregando.set(false);
    }
  }

  escolherAba(aba: AbaAfastamentos): void {
    this.aba.set(aba);
  }

  escolherPessoa(vinculoId: string): void {
    this.pessoaFiltro.set(vinculoId);
  }

  abrirModal(): void {
    this.avisoModal.set(null);
    this.modalAberto.set(true);
  }

  /** Fechar depois de resultado desconhecido relê a lista: a gravação pode ter acontecido. */
  fecharModal(): void {
    const desconhecido = this.avisoModal()?.desconhecido === true;
    this.modalAberto.set(false);
    if (desconhecido) void this.atualizarLista();
  }

  /** O recibo do servidor entra na lista; a confirmação não depende de recarregar. */
  async registrarAfastamento(formulario: FormularioAfastamento): Promise<void> {
    const inicio = brParaIso(formulario.inicio);
    if (inicio === null) return;
    this.salvando.set(true);
    this.avisoModal.set(null);
    try {
      const recibo = await this.registrar.executar({
        vinculoId: formulario.vinculoId,
        especie: formulario.especie as EspecieAfastamento,
        inicio,
        ...(formulario.fim
          ? { fim: brParaIso(formulario.fim) ?? undefined }
          : {}),
        ...(formulario.observacao.trim()
          ? { observacao: formulario.observacao.trim() }
          : {}),
      });
      this.itens.update((atual) => [recibo, ...atual]);
      this.modalAberto.set(false);
      this.aviso.set('Afastamento registrado.');
    } catch (falha) {
      this.avisoModal.set(
        avisoDeFalhaAfastamento(
          falha,
          FALHA_REGISTRAR,
          this.nomeDe(formulario.vinculoId),
        ),
      );
    } finally {
      this.salvando.set(false);
    }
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

  private nomeDe(vinculoId: string): string {
    return (
      this.pessoas()?.porVinculo.get(vinculoId)?.nome ?? PESSOA_DESCONHECIDA
    );
  }

  private linhaDe(item: AfastamentoDto): LinhaAfastamento {
    const pessoa = this.pessoas()?.porVinculo.get(item.vinculoId);
    const aberto = item.fim === null;
    return {
      id: item.id,
      vinculoId: item.vinculoId,
      nome: pessoa?.nome ?? PESSOA_DESCONHECIDA,
      cargo: pessoa?.cargo ?? '',
      especie: ROTULOS_ESPECIE[item.especie],
      inicio: isoParaBr(item.inicio),
      fim: item.fim ? isoParaBr(item.fim) : 'em aberto',
      aberto,
      prazo:
        aberto && item.prazo
          ? urgenciaDoPrazo(item.prazo.venceEm, this.hoje)
          : null,
      alertaCat: item.alertaCat,
    };
  }
}
