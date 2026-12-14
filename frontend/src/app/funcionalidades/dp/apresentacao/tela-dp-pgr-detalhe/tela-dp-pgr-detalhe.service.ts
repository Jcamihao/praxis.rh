import { computed, inject, Injectable, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { SessaoStore } from '../../../auth/aplicacao/sessao.store';
import {
  AssinarPgrUseCase,
  AtualizarPgrUseCase,
  ObterPgrUseCase,
  ObterSituacaoAssinaturaPgrUseCase,
} from '../../aplicacao/pgr.use-cases';
import type { SituacaoAssinatura } from '../../dominio/assinatura';
import type { FormularioPgr } from '../../dominio/formularios/formulario-pgr';
import {
  dataDeAtualizacaoPgr,
  ROTULOS_GRAU_RISCO,
  rotuloCargoPgr,
  type GrauRisco,
  type PgrDto,
} from '../../dominio/pgr';
import { avisoDeFalhaGravacao, type AvisoModalDp } from '../aviso-modal-dp';
import { FluxoAssinatura } from '../bloco-assinatura/fluxo-assinatura';
import type { ItemResumoAssinatura } from '../bloco-assinatura/dialogo-assinar/dialogo-assinar';
import { mensagemDeFalhaDp } from '../mensagem-dp';

const PGR_NAO_ENCONTRADO = 'PGR não encontrado.';
const FALHA_CARREGAR = 'Não foi possível carregar o PGR.';
const FALHA_SALVAR = 'Não deu para salvar. Tente de novo.';
const FALHA_ASSINAR = 'Não deu para assinar. Tente de novo.';

/** DP5 Detalhe do PGR (só ADMIN): riscos, edição e assinatura. */
@Injectable()
export class TelaDpPgrDetalheService {
  private readonly rota = inject(ActivatedRoute);
  private readonly obter = inject(ObterPgrUseCase);
  private readonly atualizar = inject(AtualizarPgrUseCase);
  private readonly obterSituacao = inject(ObterSituacaoAssinaturaPgrUseCase);
  private readonly assinar = inject(AssinarPgrUseCase);

  readonly ehAdmin = inject(SessaoStore).ehAdmin;
  /** Analista que abre o link não chama a API de PGR: a tela só explica. */
  readonly negado = computed(() => !this.ehAdmin());
  readonly carregando = signal(true);
  readonly erro = signal<string | null>(null);
  readonly pgr = signal<PgrDto | null>(null);
  readonly aviso = signal<string | null>(null);
  readonly modalEdicao = signal(false);
  readonly salvando = signal(false);
  readonly avisoModal = signal<AvisoModalDp | null>(null);
  /** null enquanto não leu; "erroAssinatura" quando a leitura falhou. */
  readonly situacao = signal<SituacaoAssinatura | null>(null);
  readonly erroAssinatura = signal(false);
  readonly empresa = signal('');

  readonly fluxoAssinatura = new FluxoAssinatura(
    {
      hashVisto: () => this.situacao()?.hashAtual ?? null,
      assinar: (hash) => this.assinar.executar(this.idDoPgr(), hash),
      aplicarRecibo: (hash, recibo) =>
        this.situacao.set({ hashAtual: hash, assinatura: recibo }),
      recarregar: () => this.recarregarEstado(),
    },
    { sucesso: 'PGR assinado.', falha: FALHA_ASSINAR },
  );

  readonly cargo = computed(() => rotuloCargoPgr(this.pgr()?.cargo ?? null));
  readonly grau = computed<GrauRisco | null>(() => this.pgr()?.risco ?? null);
  readonly rotuloGrau = computed(() => {
    const grau = this.grau();
    return grau ? ROTULOS_GRAU_RISCO[grau] : '';
  });
  readonly atualizadoEm = computed(() => {
    const pgr = this.pgr();
    return pgr ? dataDeAtualizacaoPgr(pgr.atualizadoEm) : '';
  });
  readonly subtitulo = computed(() =>
    this.pgr() ? `${this.empresa()} · ${this.cargo()}` : '',
  );
  readonly opcoesEmpresa = computed(() => {
    const pgr = this.pgr();
    return pgr ? [{ id: pgr.empresaClienteId, nome: this.empresa() }] : [];
  });
  readonly formularioParaEditar = computed<Partial<FormularioPgr> | null>(
    () => {
      const pgr = this.pgr();
      if (!pgr) return null;
      return {
        empresaClienteId: pgr.empresaClienteId,
        cargo: pgr.cargo ?? '',
        risco: pgr.risco,
        agentes: pgr.agentes,
      };
    },
  );

  /** O que a pessoa confere antes de assinar: tudo que o PGR diz, na versão que a tela mostra. */
  readonly resumoParaAssinar = computed<ItemResumoAssinatura[]>(() => {
    const pgr = this.pgr();
    if (!pgr) return [];
    return [
      { rotulo: 'Empresa', valor: this.empresa() },
      { rotulo: 'Cargo', valor: this.cargo() },
      { rotulo: 'Grau de risco', valor: this.rotuloGrau() },
      { rotulo: 'Agentes', valor: pgr.agentes },
    ];
  });

  async iniciar(): Promise<void> {
    this.erro.set(null);
    if (this.negado()) {
      this.carregando.set(false);
      return;
    }
    this.carregando.set(true);
    try {
      const achado = await this.obter.executar(
        this.idDoPgr(),
        this.empresaIndicada(),
      );
      if (!achado) {
        this.erro.set(PGR_NAO_ENCONTRADO);
        return;
      }
      this.pgr.set(achado.pgr);
      this.empresa.set(achado.empresa);
      await this.recarregarAssinatura();
    } catch (falha) {
      this.erro.set(mensagemDeFalhaDp(falha, FALHA_CARREGAR));
    } finally {
      this.carregando.set(false);
    }
  }

  async recarregarAssinatura(): Promise<void> {
    const situacao = await this.obterSituacao
      .executar(this.idDoPgr())
      .catch(() => null);
    this.guardarSituacao(situacao);
  }

  abrirEdicao(): void {
    this.avisoModal.set(null);
    this.modalEdicao.set(true);
  }

  /** Fechar depois de resultado desconhecido relê o PGR e a assinatura: a gravação pode ter acontecido. */
  fecharEdicao(): void {
    const desconhecido = this.avisoModal()?.desconhecido === true;
    this.modalEdicao.set(false);
    if (desconhecido) void this.recarregarEstado();
  }

  /**
   * O recibo do servidor troca o PGR na tela. Editar muda o conteúdo assinável: a situação
   * da assinatura antiga sai (não dá para assinar o hash velho) e é relida depois do recibo.
   */
  async salvarEdicao(formulario: FormularioPgr): Promise<void> {
    this.salvando.set(true);
    this.avisoModal.set(null);
    try {
      const recibo = await this.atualizar.executar(this.idDoPgr(), {
        risco: formulario.risco as GrauRisco,
        agentes: formulario.agentes.trim(),
      });
      this.pgr.set(recibo);
      this.situacao.set(null);
      this.modalEdicao.set(false);
      this.aviso.set('PGR salvo.');
    } catch (falha) {
      this.avisoModal.set(avisoDeFalhaGravacao(falha, FALHA_SALVAR));
      return;
    } finally {
      this.salvando.set(false);
    }
    await this.recarregarAssinatura();
  }

  private async recarregarEstado(): Promise<boolean> {
    try {
      const [achado, situacao] = await Promise.all([
        this.obter.executar(this.idDoPgr(), this.pgr()?.empresaClienteId),
        this.obterSituacao.executar(this.idDoPgr()),
      ]);
      if (!achado) return false;
      this.pgr.set(achado.pgr);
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

  private idDoPgr(): string {
    return this.rota.snapshot.paramMap.get('id') ?? '';
  }

  private empresaIndicada(): string | undefined {
    return this.rota.snapshot.queryParamMap.get('empresa') ?? undefined;
  }
}
