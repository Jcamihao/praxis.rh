import { computed, inject, Injectable, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { ServicoDownload } from '../../../../compartilhado/servico-download';
import { mensagemDeErro } from '../../../../compartilhado/mensagem-erro';
import type { ErroApi } from '../../../../nucleo/http/erro-api';
import { SessaoStore } from '../../../auth/aplicacao/sessao.store';
import {
  BaixarDossieDesligamentoUseCase,
  DefinirEstadoDesligamentoUseCase,
  DefinirMotivoDesligamentoUseCase,
  DefinirPagamentoDesligamentoUseCase,
  ObterDesligamentoUseCase,
} from '../../aplicacao/desligamentos.use-cases';
import {
  acoesDoDesligamento,
  motivoDoValor,
  type AcoesDesligamento,
  type DetalheDesligamento,
  type MotivoDesligamento,
  type ProcessoDesligamento,
} from '../../dominio/desligamento';
import { resultadoDesconhecido } from '../aviso-modal-dp';
import { mensagemDeFalhaDp } from '../mensagem-dp';
import { LeituraSequencial } from '../leitura-sequencial';

export type AvisoDesligamento = { titulo: string; desconhecido: boolean };
type Confirmacao = (processo: ProcessoDesligamento) => boolean;
type Pendente = { confirmada: Confirmacao };

export const FALHA_SEM_CERTEZA_DESLIGAMENTO =
  'Não sabemos se a mudança foi salva. Confira antes de tentar de novo.';
const FALHA_CARREGAR = 'Não foi possível carregar o desligamento.';
const FALHA_GRAVAR = 'Não deu para salvar. Tente de novo.';
const NAO_SALVOU = 'A mudança não foi salva. Tente de novo.';
const SALVO = 'Mudança salva.';
const SO_ADMIN_REABRE = 'Só o administrador reabre um desligamento.';
const FALHA_DOSSIE = 'Não deu para baixar o dossiê. Tente de novo.';
const DOSSIE_MUITOS_DOWNLOADS = 'Muitos downloads. Tente mais tarde.';

/** DP desligamento: motivo, orientações, pagamento, estado e dossiê de um vínculo. */
@Injectable()
export class TelaDpDesligamentoService {
  private readonly rota = inject(ActivatedRoute);
  private readonly obter = inject(ObterDesligamentoUseCase);
  private readonly definirMotivo = inject(DefinirMotivoDesligamentoUseCase);
  private readonly definirPagamento = inject(
    DefinirPagamentoDesligamentoUseCase,
  );
  private readonly definirEstado = inject(DefinirEstadoDesligamentoUseCase);
  private readonly baixarDossie = inject(BaixarDossieDesligamentoUseCase);
  private readonly download = inject(ServicoDownload);
  private readonly leitura = new LeituraSequencial();
  private readonly ehAdmin = inject(SessaoStore).ehAdmin;
  private readonly vinculoId =
    this.rota.snapshot.paramMap.get('vinculoId') ?? '';
  private pendente: Pendente | null = null;

  readonly carregando = signal(true);
  readonly erro = signal<string | null>(null);
  readonly aviso = signal<AvisoDesligamento | null>(null);
  readonly sucesso = signal<string | null>(null);
  readonly gravando = signal(false);
  readonly baixandoDossie = signal(false);
  readonly detalhe = signal<DetalheDesligamento | null>(null);

  readonly acoes = computed<AcoesDesligamento>(() => {
    const atual = this.detalhe();
    return atual
      ? acoesDoDesligamento(atual.estado, this.ehAdmin())
      : { concluir: false, reabrir: false };
  });
  readonly podeConcluir = computed(
    () => this.acoes().concluir && this.detalhe()?.pagoEm != null,
  );

  async iniciar(): Promise<void> {
    await this.carregar();
  }

  recarregar(): void {
    void this.carregar();
  }

  /** Botão "Reler" depois de resultado desconhecido: relê e decide, sem repetir a gravação. */
  relerAposFalha(): void {
    if (this.pendente) void this.conferir(this.pendente.confirmada);
    else this.recarregar();
  }

  motivoGuardado(): MotivoDesligamento | null {
    return this.detalhe()?.motivo ?? null;
  }

  pagamentoGuardado(): string {
    return this.detalhe()?.pagoEm ?? '';
  }

  escolherMotivo(valor: string): Promise<void> {
    const motivo = motivoDoValor(valor);
    if (motivo === this.motivoGuardado()) return Promise.resolve();
    return this.gravar(
      () => this.definirMotivo.executar(this.vinculoId, motivo),
      (processo) => processo.motivo === motivo,
      (falha) => mensagemDeFalhaDp(falha, FALHA_GRAVAR),
    );
  }

  registrarPagamento(valor: string): Promise<void> {
    const pagoEm = valor || null;
    if (pagoEm === (this.detalhe()?.pagoEm ?? null)) return Promise.resolve();
    return this.gravar(
      () => this.definirPagamento.executar(this.vinculoId, pagoEm),
      (processo) => processo.pagoEm === pagoEm,
      (falha) => mensagemDeFalhaDp(falha, FALHA_GRAVAR),
    );
  }

  concluir(): Promise<void> {
    if (!this.podeConcluir()) return Promise.resolve();
    return this.mudarEstado(
      'CONCLUIDO',
      'Não deu para concluir. Tente de novo.',
    );
  }

  reabrir(): Promise<void> {
    if (!this.acoes().reabrir) return Promise.resolve();
    return this.mudarEstado('ABERTO', 'Não deu para reabrir. Tente de novo.');
  }

  async baixarDossieCsv(): Promise<void> {
    if (this.baixandoDossie()) return;
    this.baixandoDossie.set(true);
    this.aviso.set(null);
    try {
      const arquivo = await this.baixarDossie.executar(this.vinculoId);
      this.download.salvar(arquivo.conteudo, arquivo.nomeArquivo);
    } catch (falha) {
      this.aviso.set({
        titulo: textoDaFalhaDossie(falha),
        desconhecido: false,
      });
    } finally {
      this.baixandoDossie.set(false);
    }
  }

  private mudarEstado(
    estado: ProcessoDesligamento['estado'],
    padrao: string,
  ): Promise<void> {
    return this.gravar(
      () => this.definirEstado.executar(this.vinculoId, estado),
      (processo) => processo.estado === estado,
      (falha) =>
        (falha as Partial<ErroApi> | null)?.status === 403
          ? SO_ADMIN_REABRE
          : mensagemDeFalhaDp(falha, padrao),
    );
  }

  /** Grava uma vez. Resultado desconhecido não repete: relê em silêncio e só destrava quando a releitura decide. */
  private async gravar(
    operacao: () => Promise<ProcessoDesligamento>,
    confirmada: Confirmacao,
    textoDaFalha: (falha: unknown) => string,
  ): Promise<void> {
    if (this.gravando()) return;
    this.gravando.set(true);
    this.aviso.set(null);
    this.sucesso.set(null);
    try {
      const salvo = await operacao();
      this.pendente = null;
      this.detalhe.update((atual) => (atual ? { ...atual, ...salvo } : atual));
      this.sucesso.set(SALVO);
      this.gravando.set(false);
      await this.atualizarSilencioso();
    } catch (falha) {
      if (!resultadoDesconhecido(falha as Partial<ErroApi> | null)) {
        this.gravando.set(false);
        this.aviso.set({ titulo: textoDaFalha(falha), desconhecido: false });
        return;
      }
      this.pendente = { confirmada };
      this.aviso.set({
        titulo: FALHA_SEM_CERTEZA_DESLIGAMENTO,
        desconhecido: true,
      });
      await this.conferir(confirmada);
    }
  }

  private async conferir(confirmada: Confirmacao): Promise<void> {
    const marca = this.leitura.iniciar();
    try {
      const atual = await this.obter.executar(this.vinculoId);
      if (!this.leitura.vigente(marca)) return;
      this.detalhe.set(atual);
      this.gravando.set(false);
      this.pendente = null;
      this.aviso.set(
        confirmada(atual) ? null : { titulo: NAO_SALVOU, desconhecido: false },
      );
      if (confirmada(atual)) this.sucesso.set(SALVO);
    } catch {
      // segue travada: o aviso oferece "Reler" e a gravação não é repetida
    }
  }

  /** Depois de gravar, as orientações dependem do motivo: relê em silêncio. Falha aqui não desfaz o sucesso. */
  private async atualizarSilencioso(): Promise<void> {
    const marca = this.leitura.iniciar();
    try {
      const atual = await this.obter.executar(this.vinculoId);
      if (this.leitura.vigente(marca)) this.detalhe.set(atual);
    } catch {
      // mantém o que a gravação devolveu
    }
  }

  private async carregar(): Promise<void> {
    const marca = this.leitura.iniciar();
    this.carregando.set(true);
    this.erro.set(null);
    try {
      const atual = await this.obter.executar(this.vinculoId);
      if (!this.leitura.vigente(marca)) return;
      this.detalhe.set(atual);
    } catch (falha) {
      if (!this.leitura.vigente(marca)) return;
      this.detalhe.set(null);
      this.erro.set(mensagemDeErro(falha, FALHA_CARREGAR));
    } finally {
      if (this.leitura.vigente(marca)) this.carregando.set(false);
    }
  }
}

function textoDaFalhaDossie(falha: unknown): string {
  return (falha as Partial<ErroApi> | null)?.status === 429
    ? DOSSIE_MUITOS_DOWNLOADS
    : mensagemDeFalhaDp(falha, FALHA_DOSSIE);
}
