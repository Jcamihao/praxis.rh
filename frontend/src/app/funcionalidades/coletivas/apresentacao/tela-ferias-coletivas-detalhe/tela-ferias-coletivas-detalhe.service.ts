import { computed, inject, Injectable, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { hojeSaoPaulo } from '../../../ausencias/dominio/ausencias';
import { brParaIso } from '../../../../compartilhado/data-br';
import type { ErroApi } from '../../../../nucleo/http/erro-api';
import { ListarTodasEmpresasUseCase } from '../../../empresas/aplicacao/listar-todas-empresas.use-case';
import {
  PILULA_DA_SITUACAO,
  type PilulaSituacao,
} from '../tela-ferias-coletivas/tela-ferias-coletivas.service';
import {
  AplicarFeriasColetivasUseCase,
  CancelarFeriasColetivasUseCase,
  ObterFeriasColetivasUseCase,
  RegistrarAvisoColetivaUseCase,
} from '../../aplicacao/ferias-coletivas.use-cases';
import {
  DESTINATARIOS_AVISO,
  FALHA_APLICAR,
  FALHA_AVISO,
  FALHA_CANCELAR,
  MENSAGENS_ERRO_ACAO,
  ROTULO_DESTINATARIO,
  avisoRegistradoEm,
  mensagemDeErroColetivas,
  pendenciaAposRegistro,
  type CancelamentoFeriasColetivas,
  type DestinatarioAviso,
  type PendenciaAviso,
  type PreviaFeriasColetivas,
  type ReciboAplicacao,
} from '../../dominio/ferias-coletivas';

export type AvisoDetalhe = { texto: string; desconhecido: boolean };
export type Ocupado = 'aplicar' | 'cancelar' | DestinatarioAviso | null;

const FALHA_CARREGAR =
  'Não deu para carregar o período coletivo. Tente de novo.';
const NAO_APLICOU =
  'A aplicação não aconteceu. Confira os avisos e tente de novo.';
const RESULTADO_INCIERTO =
  'Não sabemos se a ação chegou ao servidor. Recarregamos a tela para conferir.';

/** Sem resposta do servidor (rede) ou 5xx: não dá para saber se gravou; nunca repetir a gravação. */
function resultadoDesconhecido(erro: Partial<ErroApi> | null): boolean {
  const status = erro?.status ?? 0;
  return status === 0 || status >= 500;
}

/**
 * Detalhe da campanha: avisos, pré-visualização, aplicar e cancelar.
 * Aplicar é a gravação delicada: falha de rede NÃO reaplica — recarrega por
 * GET e decide pela situação (APLICADA vira sucesso).
 */
@Injectable()
export class TelaFeriasColetivasDetalheService {
  private readonly obter = inject(ObterFeriasColetivasUseCase);
  private readonly registrar = inject(RegistrarAvisoColetivaUseCase);
  private readonly aplicarUso = inject(AplicarFeriasColetivasUseCase);
  private readonly cancelarUso = inject(CancelarFeriasColetivasUseCase);
  private readonly listarEmpresas = inject(ListarTodasEmpresasUseCase);
  private readonly rota = inject(ActivatedRoute);

  private id = '';
  readonly hoje = hojeSaoPaulo(new Date());

  readonly carregando = signal(true);
  readonly erro = signal<string | null>(null);
  readonly previa = signal<PreviaFeriasColetivas | null>(null);
  readonly nomeEmpresa = signal('');
  readonly ocupado = signal<Ocupado>(null);
  readonly aviso = signal<AvisoDetalhe | null>(null);
  readonly recibo = signal<ReciboAplicacao | null>(null);
  /** Aplicou sem recibo (rede caiu depois de gravar): sucesso reconhecido pelo GET. */
  readonly aplicadaSemRecibo = signal(false);
  readonly cancelamento = signal<CancelamentoFeriasColetivas | null>(null);
  readonly confirmarAplicar = signal(false);
  readonly confirmarCancelar = signal(false);
  /** Data (dd/mm/aaaa) digitada por destinatário no formulário de aviso. */
  readonly datasAviso = signal<Partial<Record<DestinatarioAviso, string>>>({});
  readonly erroAviso = signal<Partial<Record<DestinatarioAviso, string>>>({});

  readonly planejada = computed(
    () => this.previa()?.situacao === 'PLANEJADA' || false,
  );
  readonly recarregavel = computed(() => this.previa() !== null);
  /**
   * Cópia defensiva do const compartilhado do domínio: no bundle de testes do
   * builder unit-test experimental, um field de classe que referencia direto um
   * import de chunk compartilhado chega `undefined` na instância (medido em
   * 2026-12-24; ver .superpowers/sdd/ferias-coletivas-front/revisao.md).
   */
  readonly destinatarios = [...DESTINATARIOS_AVISO];

  rotuloDestinatario(destinatario: DestinatarioAviso): string {
    return ROTULO_DESTINATARIO[destinatario];
  }

  registradoEm(destinatario: DestinatarioAviso): string | null {
    const previa = this.previa();
    return previa ? avisoRegistradoEm(previa, destinatario) : null;
  }

  pendencia(destinatario: DestinatarioAviso): PendenciaAviso | null {
    return (
      this.previa()?.pendencias.find((p) => p.destinatario === destinatario) ??
      null
    );
  }

  pilula(): PilulaSituacao | null {
    const situacao = this.previa()?.situacao;
    return situacao ? PILULA_DA_SITUACAO[situacao] : null;
  }

  async iniciar(): Promise<void> {
    this.id = this.rota.snapshot.paramMap.get('id') ?? '';
    this.carregando.set(true);
    this.erro.set(null);
    try {
      const previa = await this.obter.executar(this.id);
      this.previa.set(previa);
      void this.carregarNome(previa.empresaClienteId);
    } catch (falha) {
      this.erro.set(
        mensagemDeErroColetivas(falha, MENSAGENS_ERRO_ACAO, FALHA_CARREGAR),
      );
    } finally {
      this.carregando.set(false);
    }
  }

  recarregar(): void {
    void this.iniciar();
  }

  abrirConfirmacaoAplicar(): void {
    if (this.ocupado()) return;
    this.aviso.set(null);
    this.confirmarAplicar.set(true);
  }

  fecharConfirmacaoAplicar(): void {
    this.confirmarAplicar.set(false);
  }

  abrirConfirmacaoCancelar(): void {
    if (this.ocupado()) return;
    this.aviso.set(null);
    this.confirmarCancelar.set(true);
  }

  fecharConfirmacaoCancelar(): void {
    this.confirmarCancelar.set(false);
  }

  digitarAviso(destinatario: DestinatarioAviso, valor: string): void {
    this.datasAviso.update((atual) => ({ ...atual, [destinatario]: valor }));
    this.erroAviso.update((atual) => ({ ...atual, [destinatario]: undefined }));
  }

  /** Registra o aviso e atualiza a tela COM A RESPOSTA da rota (não recarrega a tela inteira). */
  async registrarAviso(destinatario: DestinatarioAviso): Promise<void> {
    if (this.ocupado()) return;
    const br = this.datasAviso()[destinatario] ?? '';
    const em = brParaIso(br);
    if (!em) {
      this.erroAviso.update((atual) => ({
        ...atual,
        [destinatario]: 'Data inválida. Use dd/mm/aaaa.',
      }));
      return;
    }
    if (em > this.hoje) {
      this.erroAviso.update((atual) => ({
        ...atual,
        [destinatario]: 'A data do aviso não pode ser no futuro.',
      }));
      return;
    }
    this.ocupado.set(destinatario);
    this.aviso.set(null);
    try {
      const resposta = await this.registrar.executar(this.id, destinatario, em);
      this.previa.update((atual) => {
        if (!atual) return atual;
        const pendencia = atual.pendencias.find(
          (p) => p.destinatario === destinatario,
        );
        return {
          ...atual,
          ...resposta,
          pendencias: pendencia
            ? atual.pendencias.map((p) =>
                p.destinatario === destinatario
                  ? pendenciaAposRegistro(p, em)
                  : p,
              )
            : atual.pendencias,
        };
      });
      this.datasAviso.update((atual) => ({ ...atual, [destinatario]: '' }));
    } catch (falha) {
      const desconhecido = resultadoDesconhecido(falha as Partial<ErroApi>);
      this.erroAviso.update((atual) => ({
        ...atual,
        [destinatario]: mensagemDeErroColetivas(
          falha,
          MENSAGENS_ERRO_ACAO,
          FALHA_AVISO,
        ),
      }));
      if (desconhecido) {
        this.aviso.set({ texto: RESULTADO_INCIERTO, desconhecido: true });
        await this.recargaSilenciosa();
      }
    } finally {
      this.ocupado.set(null);
    }
  }

  /**
   * Aplica a campanha. Idempotente no backend, mas a tela nunca repete sozinha:
   * se a rede falhar, recarrega por GET e decide pela situação; só volta a
   * oferecer Aplicar quando o GET confirmar que ainda está planejada.
   */
  async aplicar(): Promise<void> {
    if (this.ocupado()) return;
    this.confirmarAplicar.set(false);
    this.ocupado.set('aplicar');
    this.aviso.set(null);
    this.recibo.set(null);
    this.aplicadaSemRecibo.set(false);
    try {
      const recibo = await this.aplicarUso.executar(this.id);
      this.recibo.set(recibo);
      await this.recargaSilenciosa();
    } catch (falha) {
      if (resultadoDesconhecido(falha as Partial<ErroApi>)) {
        await this.conferirAposFalha('aplicar');
      } else {
        this.aviso.set({
          texto: mensagemDeErroColetivas(
            falha,
            MENSAGENS_ERRO_ACAO,
            FALHA_APLICAR,
          ),
          desconhecido: false,
        });
      }
    } finally {
      this.ocupado.set(null);
    }
  }

  async cancelar(): Promise<void> {
    if (this.ocupado()) return;
    this.confirmarCancelar.set(false);
    this.ocupado.set('cancelar');
    this.aviso.set(null);
    this.cancelamento.set(null);
    try {
      const resposta = await this.cancelarUso.executar(this.id);
      this.cancelamento.set(resposta);
      this.previa.update((atual) =>
        atual ? { ...atual, ...resposta } : atual,
      );
    } catch (falha) {
      if (resultadoDesconhecido(falha as Partial<ErroApi>)) {
        await this.conferirAposFalha('cancelar');
      } else {
        this.aviso.set({
          texto: mensagemDeErroColetivas(
            falha,
            MENSAGENS_ERRO_ACAO,
            FALHA_CANCELAR,
          ),
          desconhecido: false,
        });
      }
    } finally {
      this.ocupado.set(null);
    }
  }

  /** Recarrega o detalhe por GET sem mexer no estado de carregamento. */
  private async recargaSilenciosa(): Promise<void> {
    try {
      const previa = await this.obter.executar(this.id);
      this.previa.set(previa);
    } catch {
      // mantém o que a tela já mostrava; o aviso orienta a conferir
    }
  }

  /** Depois de gravação com resultado incerto: só o GET decide; APLICADA vira sucesso. */
  private async conferirAposFalha(acao: 'aplicar' | 'cancelar'): Promise<void> {
    try {
      const previa = await this.obter.executar(this.id);
      this.previa.set(previa);
      if (acao === 'aplicar' && previa.situacao === 'APLICADA') {
        this.aplicadaSemRecibo.set(true);
        this.aviso.set(null);
        return;
      }
      if (acao === 'cancelar' && previa.situacao === 'CANCELADA') {
        this.aviso.set(null);
        return;
      }
    } catch {
      // leitura também falhou: mantém o aviso de incerteza abaixo
    }
    this.aviso.set({
      texto: acao === 'aplicar' ? NAO_APLICOU : RESULTADO_INCIERTO,
      desconhecido: false,
    });
  }

  private async carregarNome(empresaClienteId: string): Promise<void> {
    try {
      const empresas = await this.listarEmpresas.executar();
      this.nomeEmpresa.set(
        empresas.find((empresa) => empresa.id === empresaClienteId)?.nome ?? '',
      );
    } catch {
      // nome é conforto: o período e a situação bastam se a leitura falhar
    }
  }
}
