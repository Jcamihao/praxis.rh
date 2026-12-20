import { computed, inject, Injectable, signal } from '@angular/core';
import type { ErroApi } from '../../../../nucleo/http/erro-api';
import { mensagemDeErro } from '../../../../compartilhado/mensagem-erro';
import type {
  FormaPilulaDp,
  TomPilulaDp,
} from '../../../../compartilhado/pilula-status/pilula-status';
import { ListarTodasEmpresasUseCase } from '../../../empresas/aplicacao/listar-todas-empresas.use-case';
import {
  ListarIndicadoresUseCase,
  ObterConferenciaUseCase,
  RegistrarConferenciaUseCase,
} from '../../aplicacao/conferencia.use-cases';
import { competenciaDaData, competenciaValida } from '../../dominio/calendario';
import {
  bloqueantes,
  desfechoDoRegistro,
  indicadorDaCompetencia,
  scorecard,
  type Conferencia,
  type DesfechoRegistro,
  type IndicadorMes,
  type ItemScorecard,
  type SituacaoItem,
} from '../../dominio/conferencia';
import { hojeIso } from '../../dominio/data-dp';
import { resultadoDesconhecido } from '../aviso-modal-dp';
import { mensagemDeFalhaDp } from '../mensagem-dp';
import { LeituraSequencial } from '../leitura-sequencial';

export type OpcaoEmpresa = { id: string; nome: string };
export type AvisoConferencia = { titulo: string; desconhecido: boolean };
export type PilulaSituacao = {
  rotulo: string;
  tom: TomPilulaDp;
  forma: FormaPilulaDp;
};
export type LinhaScorecard = ItemScorecard & { pilula: PilulaSituacao };

type Alvo = { empresaId: string; competencia: string };
type Pendente = { alvo: Alvo; antes: IndicadorMes | null };

/** Meses do histórico: o teto do backend (36). */
const JANELA_HISTORICO_MESES = 36;
const FALHA_CARREGAR = 'Não foi possível carregar a conferência.';
const FALHA_REGISTRAR = 'Não deu para registrar a conferência. Tente de novo.';
const REGISTRO_FEITO = 'Conferência registrada.';
const NAO_REGISTROU = 'A conferência não foi registrada. Tente de novo.';
export const FALHA_SEM_CERTEZA =
  'Não sabemos se a mudança foi salva. Confira antes de tentar de novo.';

const PILULA_DA_SITUACAO: Record<SituacaoItem, PilulaSituacao> = {
  OK: { rotulo: 'Em dia', tom: 'oliva', forma: 'cheio' },
  AVISO: { rotulo: 'Atenção', tom: 'amarelo', forma: 'anel' },
  BLOQUEIO: { rotulo: 'Bloqueia', tom: 'rosa', forma: 'quadrado' },
};

/** DP conferência antes do fechamento: uma empresa e um mês por vez; só a leitura mais recente escreve na tela. */
@Injectable()
export class TelaDpConferenciaService {
  private readonly listarEmpresas = inject(ListarTodasEmpresasUseCase);
  private readonly obterConferencia = inject(ObterConferenciaUseCase);
  private readonly registrarConferencia = inject(RegistrarConferenciaUseCase);
  private readonly listarIndicadores = inject(ListarIndicadoresUseCase);
  private readonly leitura = new LeituraSequencial();

  readonly carregando = signal(true);
  readonly erro = signal<string | null>(null);
  readonly aviso = signal<AvisoConferencia | null>(null);
  readonly sucesso = signal<string | null>(null);
  readonly empresas = signal<OpcaoEmpresa[]>([]);
  readonly empresaId = signal<string | null>(null);
  readonly competencia = signal(competenciaDaData(hojeIso()));
  readonly confirmando = signal(false);
  readonly registrando = signal(false);

  private readonly conferencia = signal<Conferencia | null>(null);
  private readonly serie = signal<IndicadorMes[]>([]);
  private readonly pendente = signal<Pendente | null>(null);

  readonly historico = this.serie.asReadonly();
  readonly semEmpresas = computed(
    () => !this.carregando() && this.empresas().length === 0,
  );
  readonly resumo = computed(() => this.conferencia()?.resumo ?? null);
  readonly linhas = computed<LinhaScorecard[]>(() =>
    scorecard(this.conferencia()?.checagens ?? []).map((item) => ({
      ...item,
      pilula: PILULA_DA_SITUACAO[item.situacao],
    })),
  );
  readonly bloqueios = computed(() => bloqueantes(this.linhas()));
  readonly registroAtual = computed(() =>
    indicadorDaCompetencia(this.serie(), this.competencia()),
  );
  readonly registroPendente = computed(() => this.pendente() !== null);
  readonly podeRegistrar = computed(
    () =>
      this.conferencia() !== null &&
      !this.registrando() &&
      !this.registroPendente(),
  );

  async iniciar(): Promise<void> {
    this.carregando.set(true);
    this.erro.set(null);
    try {
      const empresas = await this.listarEmpresas.executar();
      this.empresas.set(empresas.map(({ id, nome }) => ({ id, nome })));
      this.empresaId.set(empresas[0]?.id ?? null);
    } catch (falha) {
      this.erro.set(mensagemDeErro(falha, FALHA_CARREGAR));
      this.carregando.set(false);
      return;
    }
    await this.carregarMes();
  }

  escolherEmpresa(id: string): void {
    if (id === this.empresaId()) return;
    this.empresaId.set(id);
    void this.carregarMes();
  }

  escolherCompetencia(valor: string): void {
    if (!competenciaValida(valor) || valor === this.competencia()) return;
    this.competencia.set(valor);
    void this.carregarMes();
  }

  recarregar(): void {
    void this.carregarMes();
  }

  pedirConfirmacao(): void {
    if (this.podeRegistrar()) this.confirmando.set(true);
  }

  cancelarConfirmacao(): void {
    this.confirmando.set(false);
  }

  /** Grava uma vez. Resultado desconhecido não repete: relê em silêncio e só destrava quando a releitura decide. */
  async registrar(): Promise<void> {
    const alvo = this.alvoAtual();
    if (!alvo || !this.podeRegistrar()) return;
    const antes = this.registroAtual();
    this.iniciarGravacao();
    try {
      const salvo = await this.registrarConferencia.executar(
        alvo.empresaId,
        alvo.competencia,
      );
      if (!this.mesmoAlvo(alvo)) return;
      this.substituirRegistro(salvo);
      this.sucesso.set(REGISTRO_FEITO);
      this.liberar(alvo);
    } catch (falha) {
      if (this.mesmoAlvo(alvo)) await this.tratarFalha(alvo, antes, falha);
    }
  }

  /** Botão "Reler a conferência" depois de resultado desconhecido. */
  async relerRegistro(): Promise<void> {
    const pendente = this.pendente();
    if (pendente) await this.conferirRegistro(pendente.alvo, pendente.antes);
  }

  private alvoAtual(): Alvo | null {
    const empresaId = this.empresaId();
    return empresaId ? { empresaId, competencia: this.competencia() } : null;
  }

  private mesmoAlvo(alvo: Alvo): boolean {
    const atual = this.alvoAtual();
    return (
      atual !== null &&
      atual.empresaId === alvo.empresaId &&
      atual.competencia === alvo.competencia
    );
  }

  private iniciarGravacao(): void {
    this.registrando.set(true);
    this.confirmando.set(false);
    this.aviso.set(null);
    this.sucesso.set(null);
  }

  private liberar(alvo: Alvo): void {
    if (this.mesmoAlvo(alvo)) this.registrando.set(false);
  }

  private async tratarFalha(
    alvo: Alvo,
    antes: IndicadorMes | null,
    falha: unknown,
  ): Promise<void> {
    if (!resultadoDesconhecido(falha as Partial<ErroApi> | null)) {
      this.aviso.set({
        titulo: mensagemDeFalhaDp(falha, FALHA_REGISTRAR),
        desconhecido: false,
      });
      this.liberar(alvo);
      return;
    }
    this.pendente.set({ alvo, antes });
    this.aviso.set({ titulo: FALHA_SEM_CERTEZA, desconhecido: true });
    this.liberar(alvo);
    await this.conferirRegistro(alvo, antes);
  }

  private async conferirRegistro(
    alvo: Alvo,
    antes: IndicadorMes | null,
  ): Promise<void> {
    const marca = this.leitura.iniciar();
    try {
      const historico = await this.listarIndicadores.executar(
        alvo.empresaId,
        JANELA_HISTORICO_MESES,
      );
      if (!this.leitura.vigente(marca) || !this.mesmoAlvo(alvo)) return;
      this.serie.set(historico.itens);
      const desfecho: DesfechoRegistro = desfechoDoRegistro(
        antes,
        indicadorDaCompetencia(historico.itens, alvo.competencia),
      );
      this.aplicarDesfecho(alvo, desfecho);
    } catch {
      // segue travada: o botão "Reler a conferência" tenta de novo
    } finally {
      // esta leitura invalidou uma carga em andamento: sem isto a tela ficaria carregando
      if (this.leitura.vigente(marca)) this.carregando.set(false);
    }
  }

  private aplicarDesfecho(alvo: Alvo, desfecho: DesfechoRegistro): void {
    if (desfecho === 'INCERTO') return;
    this.pendente.set(null);
    this.aviso.set(null);
    if (desfecho === 'SALVOU') {
      this.sucesso.set(REGISTRO_FEITO);
      return;
    }
    this.aviso.set({ titulo: NAO_REGISTROU, desconhecido: false });
    this.liberar(alvo);
  }

  private async carregarMes(): Promise<void> {
    const marca = this.leitura.iniciar();
    const alvo = this.alvoAtual();
    this.limparEstadoDoMes(alvo);
    if (!alvo) {
      this.carregando.set(false);
      return;
    }
    this.carregando.set(true);
    try {
      const [conferencia, historico] = await Promise.all([
        this.obterConferencia.executar(alvo.empresaId, alvo.competencia),
        this.listarIndicadores.executar(alvo.empresaId, JANELA_HISTORICO_MESES),
      ]);
      if (!this.leitura.vigente(marca)) return;
      this.conferencia.set(conferencia);
      this.serie.set(historico.itens);
    } catch (falha) {
      if (!this.leitura.vigente(marca)) return;
      this.conferencia.set(null);
      this.serie.set([]);
      this.erro.set(mensagemDeErro(falha, FALHA_CARREGAR));
    } finally {
      if (this.leitura.vigente(marca)) this.carregando.set(false);
    }
  }

  /** Troca de empresa ou mês zera a tela; o pendente só sobrevive ao mesmo alvo. */
  private limparEstadoDoMes(alvo: Alvo | null): void {
    const pendente = this.pendente();
    if (pendente && (!alvo || !this.mesmoAlvoQue(pendente.alvo, alvo))) {
      this.pendente.set(null);
    }
    this.erro.set(null);
    this.aviso.set(null);
    this.sucesso.set(null);
    this.confirmando.set(false);
    this.registrando.set(false);
  }

  private mesmoAlvoQue(a: Alvo, b: Alvo): boolean {
    return a.empresaId === b.empresaId && a.competencia === b.competencia;
  }

  private substituirRegistro(salvo: IndicadorMes): void {
    this.serie.update((atual) =>
      [
        ...atual.filter((item) => item.competencia !== salvo.competencia),
        salvo,
      ].sort((a, b) => b.competencia.localeCompare(a.competencia)),
    );
  }
}
