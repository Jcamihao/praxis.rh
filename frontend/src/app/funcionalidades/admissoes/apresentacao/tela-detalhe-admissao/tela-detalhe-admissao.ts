import {
  Injector,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  effect,
  signal,
  untracked,
  viewChild,
  ViewContainerRef,
  type Type,
} from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import type { ErroApi } from '../../../../nucleo/http/erro-api';
import { ServicoDownload } from '../../../../compartilhado/servico-download';
import { AprovarDocumentoUseCase } from '../../aplicacao/aprovar-documento.use-case';
import { BaixarDocumentoUseCase } from '../../aplicacao/baixar-documento.use-case';
import { CancelarAdmissaoUseCase } from '../../aplicacao/cancelar-admissao.use-case';
import { ExportarAdmissaoUseCase } from '../../aplicacao/exportar-admissao.use-case';
import { GerarNovoLinkUseCase } from '../../aplicacao/gerar-novo-link.use-case';
import { MarcarIlegivelUseCase } from '../../aplicacao/marcar-ilegivel.use-case';
import { MontarMensagemLink } from '../../aplicacao/montar-mensagem-link';
import { ObterAdmissaoUseCase } from '../../aplicacao/obter-admissao.use-case';
import { DefinirValidadeDocumentoUseCase } from '../../aplicacao/definir-validade-documento.use-case';
import {
  podeEditarValidade,
  rotuloValidade,
  textoBotaoValidade,
  validadeParaEnvio,
} from '../../dominio/validade-documento';
import { mascararData, isoParaBr } from '../../../../compartilhado/data-br';
import { mensagemDeFalha } from '../../../../compartilhado/mensagem-erro';
import { traduzirMensagemServidor } from '../../../../compartilhado/mensagem-servidor';
import {
  valorOuPendente,
  type AdmissaoDetalhe,
  type DocumentoAdmissao,
} from '../../dominio/admissao-detalhe';
import { acoesPermitidas } from '../../dominio/acoes-permitidas';
import {
  podeAprovar,
  podeMarcarIlegivel,
  rotuloStatusDocumento,
  tamanhoTexto,
} from '../../dominio/documento';
import { rotuloTipo } from '../../../../compartilhado/rotulos-documento';
import { rotuloStatus } from '../../dominio/status-admissao';
import { formatarData } from '../../dominio/formatar-data';
import { formatarCpf, formatarTelefone } from '../../dominio/mascaras';
import { pluralizar } from '../../dominio/plural';
import { DialogoCancelamento } from './dialogo-cancelamento/dialogo-cancelamento';
import { DialogoExportacao } from './dialogo-exportacao/dialogo-exportacao';
import { AvisoErro } from '../../../../compartilhado/aviso-erro/aviso-erro';
import { Icone } from '../../../../compartilhado/icone/icone';
import { SessaoStore } from '../../../auth/aplicacao/sessao.store';

const CHAVE_EXPORTAR = 'exportar';

/**
 * Detalhe da admissão (TELAS-R1 §1.4 e TELAS-R2): dados, documentos com
 * conferência, novo link, cancelamento e exportação. Cada ação roda uma vez
 * por clique: enquanto uma espera, as demais ficam desativadas.
 */
@Component({
  selector: 'prax-detalhe-admissao',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AvisoErro,
    Icone,
    RouterLink,
    DialogoExportacao,
    DialogoCancelamento,
  ],
  templateUrl: './tela-detalhe-admissao.html',
  styleUrl: './tela-detalhe-admissao.scss',
})
export class TelaDetalheAdmissao {
  private readonly rota = inject(ActivatedRoute);
  private readonly destruir = inject(DestroyRef);
  private readonly obter = inject(ObterAdmissaoUseCase);
  private readonly aprovar = inject(AprovarDocumentoUseCase);
  private readonly marcarIlegivel = inject(MarcarIlegivelUseCase);
  private readonly baixar = inject(BaixarDocumentoUseCase);
  private readonly gerarLink = inject(GerarNovoLinkUseCase);
  private readonly cancelar = inject(CancelarAdmissaoUseCase);
  private readonly exportar = inject(ExportarAdmissaoUseCase);
  private readonly montarMensagem = inject(MontarMensagemLink);
  private readonly download = inject(ServicoDownload);
  /** Caso de uso da validade é resolvido na hora de salvar: a tela não depende dele para abrir. */
  private readonly injetor = inject(Injector);

  private readonly admissaoId = this.rota.snapshot.paramMap.get('id') ?? '';
  private temporizador: ReturnType<typeof setInterval> | null = null;

  protected readonly admissao = signal<AdmissaoDetalhe | null>(null);
  protected readonly carregando = signal(true);
  protected readonly erroCarga = signal<string | null>(null);
  protected readonly ocupado = signal<string | null>(null);
  protected readonly falhaAcao = signal<string | null>(null);
  protected readonly aviso = signal<string | null>(null);
  private readonly esperas = signal<Record<string, number>>({});
  protected readonly esperaSegundos = computed(
    () => this.esperas()[CHAVE_EXPORTAR] ?? 0,
  );
  private readonly chaveFalha = signal<string | null>(null);
  protected readonly esperaDaFalha = computed(() => {
    const chave = this.chaveFalha();
    return chave ? (this.esperas()[chave] ?? 0) : 0;
  });
  /** Validade em edição: uma por vez, com o texto como o usuário digita (dd/mm/aaaa). */
  protected readonly validadeEmEdicao = signal<{
    id: string;
    texto: string;
  } | null>(null);
  protected readonly erroValidade = signal<{
    id: string;
    texto: string;
  } | null>(null);
  protected readonly salvandoValidade = signal(false);
  protected readonly dialogoExportacao = signal(false);
  protected readonly dialogoCancelamento = signal(false);
  protected readonly mensagemNovoLink = signal<string | null>(null);
  protected readonly linkCopiado = signal(false);

  /** O cartão de checklist só existe com o módulo DP ligado; sem ele a admissão não muda. */
  protected readonly comDp = inject(SessaoStore).temModulo('DP');
  /** Carregado sob demanda: o grupo DP não entra no bundle inicial. */
  protected readonly cartaoChecklist = signal<Type<unknown> | null>(null);
  private readonly ancoraChecklist = viewChild('ancoraChecklist', {
    read: ViewContainerRef,
  });

  protected readonly rotuloStatus = rotuloStatus;
  protected readonly rotuloStatusDocumento = rotuloStatusDocumento;
  protected readonly rotuloTipo = rotuloTipo;
  protected readonly rotuloValidade = rotuloValidade;
  protected readonly podeEditarValidade = podeEditarValidade;
  protected readonly textoBotaoValidade = textoBotaoValidade;
  protected readonly mascararData = mascararData;
  protected readonly valorOuPendente = valorOuPendente;
  protected readonly acoesDe = acoesPermitidas;
  protected readonly podeAprovar = podeAprovar;
  protected readonly podeMarcarIlegivel = podeMarcarIlegivel;
  protected readonly formatarData = formatarData;
  protected readonly formatarCpf = formatarCpf;
  protected readonly formatarTelefone = formatarTelefone;
  protected readonly pluralizar = pluralizar;

  constructor() {
    this.destruir.onDestroy(() => this.pararEspera());
    void this.carregar();
    if (this.comDp) void this.carregarCartaoChecklist();
    effect(() => this.montarCartaoChecklist());
  }

  /** Cria o cartão uma vez, quando o ponto de ancoragem e o componente existem. */
  private montarCartaoChecklist(): void {
    const ancora = this.ancoraChecklist();
    const cartao = this.cartaoChecklist();
    if (!ancora || !cartao) return;
    untracked(() => {
      ancora.clear();
      ancora.createComponent(cartao).setInput('admissaoId', this.admissaoId);
    });
  }

  private async carregarCartaoChecklist(): Promise<void> {
    try {
      const modulo =
        await import('../../../dp/apresentacao/cartao-checklist-admissao/cartao-checklist-admissao');
      this.cartaoChecklist.set(modulo.CartaoChecklistAdmissao);
    } catch {
      // sem o cartão a admissão continua inteira; o texto de espera segue na tela
    }
  }

  protected async carregar(): Promise<void> {
    this.carregando.set(true);
    this.erroCarga.set(null);
    try {
      this.admissao.set(await this.obter.executar(this.admissaoId));
    } catch (falha) {
      this.erroCarga.set(
        (falha as ErroApi)?.status === 404
          ? 'Não achamos esta admissão. Volte para a lista.'
          : 'Não deu para carregar a admissão. Tente de novo.',
      );
    } finally {
      this.carregando.set(false);
    }
  }

  protected aprovarDocumento(documento: DocumentoAdmissao): Promise<void> {
    return this.operar(
      `documento:${documento.id}`,
      async () => this.aprovar.executar(this.admissaoId, documento.id),
      'Documento aprovado.',
    );
  }

  protected marcarDocumentoIlegivel(
    documento: DocumentoAdmissao,
  ): Promise<void> {
    return this.operar(
      `documento:${documento.id}`,
      async () => this.marcarIlegivel.executar(this.admissaoId, documento.id),
      'Marcado como ilegível.',
    );
  }

  protected verArquivo(documento: DocumentoAdmissao): Promise<void> {
    return this.operar(
      `arquivo:${documento.id}`,
      async () => {
        const arquivo = await this.baixar.executar(this.admissaoId, documento);
        this.download.salvar(arquivo.conteudo, arquivo.nomeArquivo);
        return null;
      },
      '',
    );
  }

  protected gerarNovoLink(): Promise<void> {
    return this.operar(
      'link',
      async () => {
        const criado = await this.gerarLink.executar(this.admissaoId);
        this.mensagemNovoLink.set(
          this.montarMensagem.montar(
            window.location.origin,
            criado.token,
            criado.linkExpiraEm,
          ),
        );
        this.linkCopiado.set(false);
        return this.atualizarAposAcao();
      },
      'Novo link gerado. O link anterior deixou de valer.',
    );
  }

  protected cancelarAdmissao(): Promise<void> {
    this.dialogoCancelamento.set(false);
    return this.operar(
      'cancelar',
      async () => this.cancelar.executar(this.admissaoId),
      'Admissão cancelada.',
    );
  }

  protected abrirExportacao(admissao: AdmissaoDetalhe): void {
    if (this.acoesDe(admissao.status).exportar === 'primeira') {
      this.dialogoExportacao.set(true);
      return;
    }
    void this.exportarCsv();
  }

  protected exportarCsv(): Promise<void> {
    this.dialogoExportacao.set(false);
    if (this.esperaSegundos() > 0) return Promise.resolve();
    return this.operar(
      'exportar',
      async () => {
        const arquivo = await this.exportar.executar(this.admissaoId);
        this.download.salvar(arquivo.conteudo, arquivo.nomeArquivo);
        return this.atualizarAposAcao();
      },
      'CSV baixado.',
    );
  }

  protected esperando(chave: string): boolean {
    return (this.esperas()[chave] ?? 0) > 0;
  }

  protected async copiarLink(): Promise<void> {
    const mensagem = this.mensagemNovoLink();
    if (!mensagem) return;
    await navigator.clipboard?.writeText(mensagem);
    this.linkCopiado.set(true);
  }

  protected abrirValidade(documento: DocumentoAdmissao): void {
    this.erroValidade.set(null);
    this.validadeEmEdicao.set({
      id: documento.id,
      texto: documento.validade ? isoParaBr(documento.validade) : '',
    });
  }

  protected cancelarValidade(): void {
    this.validadeEmEdicao.set(null);
    this.erroValidade.set(null);
  }

  protected digitarValidade(evento: Event): void {
    const campo = evento.target as HTMLInputElement;
    const mascarado = mascararData(campo.value);
    campo.value = mascarado;
    const edicao = this.validadeEmEdicao();
    if (edicao) this.validadeEmEdicao.set({ ...edicao, texto: mascarado });
  }

  protected enviarValidade(evento: Event, documento: DocumentoAdmissao): void {
    evento.preventDefault();
    void this.salvarValidade(documento);
  }

  /** Grava a validade e atualiza só o documento na tela (sem recarregar a admissão inteira). */
  private async salvarValidade(documento: DocumentoAdmissao): Promise<void> {
    const edicao = this.validadeEmEdicao();
    if (!edicao || edicao.id !== documento.id || this.salvandoValidade())
      return;
    const envio = validadeParaEnvio(edicao.texto);
    if (envio.invalida) {
      this.erroValidade.set({
        id: documento.id,
        texto: 'Data inválida. Use dd/mm/aaaa.',
      });
      return;
    }
    this.salvandoValidade.set(true);
    this.erroValidade.set(null);
    try {
      const recibo = await this.injetor
        .get(DefinirValidadeDocumentoUseCase)
        .executar(this.admissaoId, documento.id, envio.valor);
      this.admissao.update((atual) =>
        atual
          ? {
              ...atual,
              documentos: atual.documentos.map((d) =>
                d.id === documento.id ? { ...d, validade: recibo.validade } : d,
              ),
            }
          : atual,
      );
      this.validadeEmEdicao.set(null);
      this.aviso.set('Validade salva.');
    } catch (falha) {
      const mensagem = (falha as Partial<ErroApi> | null)?.mensagem ?? '';
      this.erroValidade.set({
        id: documento.id,
        texto:
          traduzirMensagemServidor(mensagem)?.frase ??
          mensagemDeFalha(
            falha,
            'Não deu para salvar a validade. Tente de novo.',
          ),
      });
    } finally {
      this.salvandoValidade.set(false);
    }
  }

  protected metaDocumento(documento: DocumentoAdmissao): string {
    const partes = [
      tamanhoTexto(documento.tamanho),
      documento.enviadoEm ? formatarData(documento.enviadoEm) : '',
    ].filter(Boolean);
    return partes.join(' · ') || '—';
  }

  protected nomeCsv(): string {
    return `admissao-${this.admissaoId}.csv`;
  }

  private async operar(
    chave: string,
    acao: () => Promise<AdmissaoDetalhe | null>,
    sucesso: string,
  ): Promise<void> {
    if (this.ocupado() !== null) return;
    this.ocupado.set(chave);
    this.chaveFalha.set(null);
    this.falhaAcao.set(null);
    this.aviso.set(null);
    try {
      const atualizada = await acao();
      if (atualizada) this.admissao.set(atualizada);
      if (sucesso) this.aviso.set(sucesso);
    } catch (falha) {
      this.tratarFalha(falha, chave);
    } finally {
      this.ocupado.set(null);
    }
  }

  /** Depois de uma ação que já gravou, recarregar não pode desfazer o sucesso. */
  private async atualizarAposAcao(): Promise<AdmissaoDetalhe | null> {
    try {
      return await this.obter.executar(this.admissaoId);
    } catch {
      return null;
    }
  }

  private tratarFalha(falha: unknown, chave: string): void {
    const erro = falha as ErroApi;
    if (erro?.status === 409) {
      this.falhaAcao.set('Esta admissão mudou. Recarregamos a versão atual.');
      void this.carregar();
      return;
    }
    if (erro?.status === 429) {
      this.iniciarEspera(chave, erro.retryAfterSegundos ?? 60);
      this.chaveFalha.set(chave);
      this.falhaAcao.set(
        chave === CHAVE_EXPORTAR
          ? 'Você exportou muitas vezes.'
          : 'Muitas tentativas seguidas.',
      );
      return;
    }
    this.falhaAcao.set(
      erro?.mensagem ?? 'Não deu para concluir. Tente de novo.',
    );
  }

  private iniciarEspera(chave: string, segundos: number): void {
    this.esperas.update((atuais) => ({ ...atuais, [chave]: segundos }));
    this.temporizador ??= setInterval(() => this.tick(), 1000);
  }

  private tick(): void {
    this.esperas.update((atuais) =>
      Object.fromEntries(
        Object.entries(atuais).map(([chave, restante]) => [
          chave,
          Math.max(0, restante - 1),
        ]),
      ),
    );
    if (Object.values(this.esperas()).every((restante) => restante === 0)) {
      this.pararEspera();
    }
  }

  private pararEspera(): void {
    if (this.temporizador !== null) clearInterval(this.temporizador);
    this.temporizador = null;
  }
}
