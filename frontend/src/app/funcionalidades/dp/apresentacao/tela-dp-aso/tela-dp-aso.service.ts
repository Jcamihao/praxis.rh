import { computed, inject, Injectable, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { brParaIso, isoParaBr } from '../../../../compartilhado/data-br';
import { ServicoDownload } from '../../../../compartilhado/servico-download';
import type { ErroApi } from '../../../../nucleo/http/erro-api';
import { SessaoStore } from '../../../auth/aplicacao/sessao.store';
import {
  AnexarAsoUseCase,
  AssinarAsoUseCase,
  BaixarAnexoAsoUseCase,
  ListarAsosUseCase,
  ObterAsoUseCase,
  ObterSituacaoAssinaturaAsoUseCase,
  RegistrarAsoUseCase,
} from '../../aplicacao/asos.use-cases';
import { PessoasDoDp, type PessoaDoDp } from '../../aplicacao/pessoas-do-dp';
import { extensaoDoAnexo } from '../../dominio/anexo-aso';
import {
  ROTULOS_RESULTADO_ASO,
  ROTULOS_TIPO_ASO,
  type AsoDto,
  type ResultadoAso,
  type TipoAso,
} from '../../dominio/aso';
import { hojeIso } from '../../dominio/data-dp';
import type { SituacaoAssinatura } from '../../dominio/assinatura';
import type { FormularioAso } from '../../dominio/formularios/formulario-aso';
import {
  urgenciaDoVencimento,
  type UrgenciaPrazo,
} from '../../dominio/urgencia-prazo';
import { avisoDeFalhaGravacao, type AvisoModalDp } from '../aviso-modal-dp';
import { FluxoAssinatura } from '../bloco-assinatura/fluxo-assinatura';
import type { ItemResumoAssinatura } from '../bloco-assinatura/dialogo-assinar/dialogo-assinar';
import { mensagemDeFalhaDp } from '../mensagem-dp';
import type { OpcaoPessoaDp } from '../opcoes-pessoa-dp';

export type ModalAso = 'corrigir' | 'anexar' | null;

const PESSOA_DESCONHECIDA = 'Pessoa';
const FALHA_CARREGAR = 'Não foi possível carregar o ASO.';
const FALHA_CORRIGIR = 'Não deu para salvar a correção. Tente de novo.';
const FALHA_ANEXAR = 'Não deu para salvar o anexo. Tente de novo.';
const FALHA_ASSINAR = 'Não deu para assinar. Tente de novo.';
const FALHA_BAIXAR = 'Não deu para baixar o anexo. Tente de novo.';
const ANEXO_NAO_ENCONTRADO = 'Anexo não encontrado.';

/** DP3 Detalhe do ASO: resultado, anexo e assinatura; corrigir e anexar em modal. */
@Injectable()
export class TelaDpAsoService {
  private readonly rota = inject(ActivatedRoute);
  private readonly obter = inject(ObterAsoUseCase);
  private readonly listarAsos = inject(ListarAsosUseCase);
  private readonly registrar = inject(RegistrarAsoUseCase);
  private readonly anexar = inject(AnexarAsoUseCase);
  private readonly baixarAnexo = inject(BaixarAnexoAsoUseCase);
  private readonly obterSituacao = inject(ObterSituacaoAssinaturaAsoUseCase);
  private readonly assinar = inject(AssinarAsoUseCase);
  private readonly pessoasDoDp = inject(PessoasDoDp);
  private readonly download = inject(ServicoDownload);
  private readonly hoje = hojeIso();

  readonly ehAdmin = inject(SessaoStore).ehAdmin;
  readonly carregando = signal(true);
  readonly erro = signal<string | null>(null);
  readonly aso = signal<AsoDto | null>(null);
  readonly aviso = signal<string | null>(null);
  readonly avisoAnexo = signal<string | null>(null);
  readonly modal = signal<ModalAso>(null);
  readonly salvando = signal(false);
  readonly avisoModal = signal<AvisoModalDp | null>(null);
  /** null enquanto não leu; "erroAssinatura" quando a leitura falhou. */
  readonly situacao = signal<SituacaoAssinatura | null>(null);
  readonly erroAssinatura = signal(false);
  /** Id do ASO que corrigiu este, quando se sabe (corrigido agora ou achado na lista do vínculo). */
  readonly corrigidoPorId = signal<string | null>(null);

  private readonly pessoa = signal<PessoaDoDp | null>(null);
  private readonly empresa = signal('');
  private readonly vencimento = signal<string | null>(null);

  readonly fluxoAssinatura = new FluxoAssinatura(
    {
      hashVisto: () => this.situacao()?.hashAtual ?? null,
      assinar: (hash) => this.assinar.executar(this.idDoAso(), hash),
      aplicarRecibo: (hash, recibo) =>
        this.situacao.set({ hashAtual: hash, assinatura: recibo }),
      recarregar: () => this.recarregarEstado(),
    },
    { sucesso: 'ASO assinado.', falha: FALHA_ASSINAR },
  );

  readonly nome = computed(() => this.pessoa()?.nome ?? PESSOA_DESCONHECIDA);
  readonly pessoaEVinculo = computed(() => {
    const pessoa = this.pessoa();
    if (!pessoa) return PESSOA_DESCONHECIDA;
    return [pessoa.nome, pessoa.cargo, this.empresa()]
      .filter(Boolean)
      .join(' · ');
  });
  readonly opcaoPessoa = computed<OpcaoPessoaDp[]>(() => {
    const aso = this.aso();
    return aso
      ? [{ vinculoId: aso.vinculoId, rotulo: this.pessoaEVinculo() }]
      : [];
  });
  readonly tipo = computed(() => {
    const aso = this.aso();
    return aso ? ROTULOS_TIPO_ASO[aso.tipo] : '';
  });
  readonly realizadaEm = computed(() =>
    isoParaBr(this.aso()?.realizadaEm ?? ''),
  );
  readonly resultado = computed(() => {
    const aso = this.aso();
    return aso ? ROTULOS_RESULTADO_ASO[aso.resultado] : '';
  });
  readonly corrigido = computed(() => this.aso()?.corrigida === true);
  readonly temAnexo = computed(() => this.aso()?.arquivoId != null);

  /** Validade vem da lista do vínculo; ASO corrigido não tem validade própria. */
  readonly validade = computed<{
    data: string;
    urgencia: UrgenciaPrazo;
  } | null>(() => {
    const venceEm = this.vencimento();
    if (!venceEm || this.corrigido()) return null;
    return {
      data: isoParaBr(venceEm),
      urgencia: urgenciaDoVencimento(venceEm, this.hoje),
    };
  });

  readonly formularioParaCorrigir = computed<Partial<FormularioAso> | null>(
    () => {
      const aso = this.aso();
      if (!aso) return null;
      return {
        vinculoId: aso.vinculoId,
        tipo: aso.tipo,
        realizadaEm: isoParaBr(aso.realizadaEm),
        resultado: aso.resultado,
        emissor: aso.emissor,
        observacao: aso.observacao ?? '',
      };
    },
  );

  /** O que a pessoa confere antes de assinar: tudo que o ASO diz, na versão que a tela mostra. */
  readonly resumoParaAssinar = computed<ItemResumoAssinatura[]>(() => {
    const aso = this.aso();
    if (!aso) return [];
    return [
      { rotulo: 'Pessoa', valor: this.nome() },
      { rotulo: 'Tipo', valor: this.tipo() },
      { rotulo: 'Data', valor: this.realizadaEm() },
      { rotulo: 'Resultado', valor: this.resultado() },
      { rotulo: 'Emissor', valor: aso.emissor },
      ...(aso.observacao
        ? [{ rotulo: 'Observação', valor: aso.observacao }]
        : []),
      { rotulo: 'Anexo', valor: aso.arquivoId ? 'Anexado' : 'Sem anexo' },
    ];
  });

  async iniciar(): Promise<void> {
    this.carregando.set(true);
    this.erro.set(null);
    try {
      const aso = await this.obter.executar(this.idDoAso());
      this.aso.set(aso);
      const [pessoas, situacao, lista] = await Promise.allSettled([
        this.pessoasDoDp.carregar(),
        this.obterSituacao.executar(aso.id),
        this.listarAsos.executar({ vinculoId: aso.vinculoId }),
      ]);
      if (pessoas.status === 'fulfilled') {
        const pessoa = pessoas.value.porVinculo.get(aso.vinculoId) ?? null;
        this.pessoa.set(pessoa);
        this.empresa.set(
          pessoa
            ? (pessoas.value.nomeDaEmpresa.get(pessoa.empresaClienteId) ?? '')
            : '',
        );
      }
      this.guardarSituacao(
        situacao.status === 'fulfilled' ? situacao.value : null,
      );
      if (lista.status === 'fulfilled') {
        const itens = lista.value.itens;
        this.vencimento.set(
          itens.find((item) => item.id === aso.id)?.derive.venceEm ?? null,
        );
        this.corrigidoPorId.set(
          itens.find((item) => item.corrigindoId === aso.id)?.id ?? null,
        );
      }
    } catch (falha) {
      this.erro.set(mensagemDeFalhaDp(falha, FALHA_CARREGAR));
    } finally {
      this.carregando.set(false);
    }
  }

  async recarregarAssinatura(): Promise<void> {
    const situacao = await this.obterSituacao
      .executar(this.idDoAso())
      .catch(() => null);
    this.guardarSituacao(situacao);
  }

  abrirModal(modal: Exclude<ModalAso, null>): void {
    this.avisoModal.set(null);
    this.modal.set(modal);
  }

  /** Fechar depois de resultado desconhecido relê o ASO e a assinatura: a gravação pode ter acontecido. */
  fecharModal(): void {
    const desconhecido = this.avisoModal()?.desconhecido === true;
    this.modal.set(null);
    if (desconhecido) void this.recarregarEstado();
  }

  /** A correção vira um ASO novo; o recibo diz qual, e o atual passa a corrigido. */
  async corrigirAso(formulario: FormularioAso): Promise<void> {
    const atual = this.aso();
    const realizadaEm = brParaIso(formulario.realizadaEm);
    if (!atual || realizadaEm === null) return;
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
        corrigindoId: atual.id,
      });
      this.aso.set({ ...atual, corrigida: true });
      this.corrigidoPorId.set(recibo.id);
      this.modal.set(null);
      this.aviso.set('ASO corrigido. O anterior ficou guardado.');
    } catch (falha) {
      this.avisoModal.set(avisoDeFalhaGravacao(falha, FALHA_CORRIGIR));
    } finally {
      this.salvando.set(false);
    }
  }

  /** Anexar muda o conteúdo assinável: depois do recibo, relê o estado da assinatura. */
  async anexarArquivo(conteudoBase64: string): Promise<void> {
    const atual = this.aso();
    if (!atual) return;
    this.salvando.set(true);
    this.avisoModal.set(null);
    try {
      const recibo = await this.anexar.executar(atual.id, conteudoBase64);
      this.aso.set({ ...atual, arquivoId: recibo.arquivoId });
      this.avisoAnexo.set(null);
      this.modal.set(null);
      this.aviso.set('Anexo salvo.');
      await this.recarregarAssinatura();
    } catch (falha) {
      this.avisoModal.set(avisoDeFalhaGravacao(falha, FALHA_ANEXAR));
    } finally {
      this.salvando.set(false);
    }
  }

  async baixar(): Promise<void> {
    const atual = this.aso();
    if (!atual) return;
    this.avisoAnexo.set(null);
    try {
      const blob = await this.baixarAnexo.executar(atual.id);
      this.download.salvar(
        blob,
        `aso-${atual.id}.${extensaoDoAnexo(blob.type)}`,
      );
    } catch (falha) {
      const naoEncontrado = (falha as Partial<ErroApi> | null)?.status === 404;
      this.avisoAnexo.set(naoEncontrado ? ANEXO_NAO_ENCONTRADO : FALHA_BAIXAR);
    }
  }

  private async recarregarEstado(): Promise<boolean> {
    try {
      const [aso, situacao] = await Promise.all([
        this.obter.executar(this.idDoAso()),
        this.obterSituacao.executar(this.idDoAso()),
      ]);
      this.aso.set(aso);
      this.guardarSituacao(situacao);
      return true;
    } catch {
      return false;
    }
  }

  private guardarSituacao(situacao: SituacaoAssinatura | null): void {
    this.situacao.set(situacao);
    this.erroAssinatura.set(situacao === null);
  }

  private idDoAso(): string {
    return this.rota.snapshot.paramMap.get('id') ?? '';
  }
}
