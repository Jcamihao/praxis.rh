import { computed, inject, Injectable, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { isoParaBr } from '../../../../compartilhado/data-br';
import {
  EncerrarAfastamentoUseCase,
  ObterPrazoAfastamentoUseCase,
  ProrrogarAfastamentoUseCase,
} from '../../aplicacao/afastamentos.use-cases';
import { ListarCatsUseCase } from '../../aplicacao/cats.use-cases';
import { PessoasDoDp, type PessoaDoDp } from '../../aplicacao/pessoas-do-dp';
import {
  ROTULOS_ESPECIE,
  ROTULOS_PRAZO,
  type AfastamentoDto,
  type Prorrogacao,
} from '../../dominio/afastamento';
import {
  ocorrenciaDaCat,
  ROTULOS_TIPO_CAT,
  rotuloEstadoCat,
  type CatDto,
} from '../../dominio/cat';
import { hojeIso } from '../../dominio/data-dp';
import { urgenciaDoPrazo } from '../../dominio/urgencia-prazo';
import { mensagemDeFalhaDp } from '../mensagem-dp';
import { avisoDeFalhaAfastamento, type AvisoModalDp } from '../aviso-modal-dp';

export type ModalAfastamento = 'encerrar' | 'prorrogar' | null;

export type LinhaCatLigada = {
  id: string;
  titulo: string;
  ocorrencia: string;
  aberta: boolean;
  rotulo: string;
};

const PESSOA_DESCONHECIDA = 'Pessoa';
const FALHA_CARREGAR = 'Não foi possível carregar o afastamento.';
const FALHA_ENCERRAR = 'Não deu para encerrar. Tente de novo.';
const FALHA_PRORROGAR = 'Não deu para registrar a prorrogação. Tente de novo.';

/** DP2 Detalhe: período, prazo e CAT ligadas de um afastamento; encerrar e prorrogar em modal. */
@Injectable()
export class TelaDpAfastamentoService {
  private readonly rota = inject(ActivatedRoute);
  private readonly obter = inject(ObterPrazoAfastamentoUseCase);
  private readonly encerrar = inject(EncerrarAfastamentoUseCase);
  private readonly prorrogar = inject(ProrrogarAfastamentoUseCase);
  private readonly listarCats = inject(ListarCatsUseCase);
  private readonly pessoasDoDp = inject(PessoasDoDp);
  private readonly hoje = hojeIso();

  readonly carregando = signal(true);
  readonly erro = signal<string | null>(null);
  readonly afastamento = signal<AfastamentoDto | null>(null);
  readonly aviso = signal<string | null>(null);
  readonly modal = signal<ModalAfastamento>(null);
  readonly salvando = signal(false);
  readonly avisoModal = signal<AvisoModalDp | null>(null);

  private readonly pessoa = signal<PessoaDoDp | null>(null);
  private readonly empresa = signal('');
  private readonly cats = signal<CatDto[] | null>(null);

  readonly nome = computed(() => this.pessoa()?.nome ?? PESSOA_DESCONHECIDA);
  readonly pessoaEVinculo = computed(() => {
    const pessoa = this.pessoa();
    if (!pessoa) return PESSOA_DESCONHECIDA;
    return [pessoa.nome, pessoa.cargo, this.empresa()]
      .filter(Boolean)
      .join(' · ');
  });
  readonly especie = computed(() => {
    const dto = this.afastamento();
    return dto ? ROTULOS_ESPECIE[dto.especie] : '';
  });
  readonly inicio = computed(() => isoParaBr(this.afastamento()?.inicio ?? ''));
  readonly fim = computed(() => {
    const fim = this.afastamento()?.fim;
    return fim ? isoParaBr(fim) : 'em aberto';
  });
  readonly aberto = computed(() => this.afastamento()?.fim === null);
  readonly periodo = computed(() =>
    this.aberto()
      ? `desde ${this.inicio()}`
      : `${this.inicio()} a ${this.fim()}`,
  );

  readonly prazo = computed(() => {
    const prazo = this.afastamento()?.prazo;
    if (!prazo) return null;
    return {
      nome: ROTULOS_PRAZO[prazo.codigo],
      calculo: prazo.descricao,
      data: isoParaBr(prazo.venceEm),
      urgencia: urgenciaDoPrazo(prazo.venceEm, this.hoje),
    };
  });

  /** null quando a lista de CAT não carregou. */
  readonly catsLigadas = computed<LinhaCatLigada[] | null>(() => {
    const todas = this.cats();
    if (!todas) return null;
    return todas
      .filter((cat) => cat.afastamentoId === this.afastamento()?.id)
      .map((cat) => ({
        id: cat.id,
        titulo: `CAT de ${ROTULOS_TIPO_CAT[cat.tipo].toLowerCase()}`,
        ocorrencia: `Ocorrência em ${ocorrenciaDaCat(cat.ocorridoEm)}`,
        aberta: cat.enviadoEm === null,
        rotulo: rotuloEstadoCat(cat),
      }));
  });

  async iniciar(): Promise<void> {
    this.carregando.set(true);
    this.erro.set(null);
    try {
      const dto = await this.obter.executar(
        this.rota.snapshot.paramMap.get('id') ?? '',
      );
      this.afastamento.set(dto);
      const [pessoas, cats] = await Promise.allSettled([
        this.pessoasDoDp.carregar(),
        this.listarCats.executar(),
      ]);
      if (pessoas.status === 'fulfilled') {
        const pessoa = pessoas.value.porVinculo.get(dto.vinculoId) ?? null;
        this.pessoa.set(pessoa);
        this.empresa.set(
          pessoa
            ? (pessoas.value.nomeDaEmpresa.get(pessoa.empresaClienteId) ?? '')
            : '',
        );
      }
      this.cats.set(cats.status === 'fulfilled' ? cats.value.itens : null);
    } catch (falha) {
      this.erro.set(mensagemDeFalhaDp(falha, FALHA_CARREGAR));
    } finally {
      this.carregando.set(false);
    }
  }

  abrirModal(modal: Exclude<ModalAfastamento, null>): void {
    this.avisoModal.set(null);
    this.modal.set(modal);
  }

  /** Fechar depois de resultado desconhecido relê o afastamento: a gravação pode ter acontecido. */
  fecharModal(): void {
    const desconhecido = this.avisoModal()?.desconhecido === true;
    this.modal.set(null);
    if (desconhecido) void this.atualizarAfastamento();
  }

  async encerrarAfastamento(fim: string): Promise<void> {
    await this.gravar(
      (id) => this.encerrar.executar(id, fim),
      'Afastamento encerrado.',
      FALHA_ENCERRAR,
    );
  }

  async prorrogarAfastamento(prorrogacao: Prorrogacao): Promise<void> {
    await this.gravar(
      (id) => this.prorrogar.executar(id, prorrogacao),
      'Prorrogação registrada.',
      FALHA_PRORROGAR,
    );
  }

  /** Releitura silenciosa: falha aqui não vira erro de tela. */
  private async atualizarAfastamento(): Promise<void> {
    try {
      this.afastamento.set(
        await this.obter.executar(this.rota.snapshot.paramMap.get('id') ?? ''),
      );
    } catch {
      // o afastamento que a tela já mostra continua valendo
    }
  }

  /** O recibo do servidor substitui o afastamento na tela (com o prazo recalculado). */
  private async gravar(
    acao: (id: string) => Promise<AfastamentoDto>,
    sucesso: string,
    padrao: string,
  ): Promise<void> {
    const atual = this.afastamento();
    if (!atual) return;
    this.salvando.set(true);
    this.avisoModal.set(null);
    try {
      this.afastamento.set(await acao(atual.id));
      this.modal.set(null);
      this.aviso.set(sucesso);
    } catch (falha) {
      this.avisoModal.set(avisoDeFalhaAfastamento(falha, padrao, this.nome()));
    } finally {
      this.salvando.set(false);
    }
  }
}
