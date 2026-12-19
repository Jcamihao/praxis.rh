import { computed, inject, Injectable, signal } from '@angular/core';
import { mensagemDeErro } from '../../../../compartilhado/mensagem-erro';
import type {
  FormaPilulaDp,
  TomPilulaDp,
} from '../../../../compartilhado/pilula-status/pilula-status';
import { SessaoStore } from '../../../auth/aplicacao/sessao.store';
import { ListarTodasEmpresasUseCase } from '../../../empresas/aplicacao/listar-todas-empresas.use-case';
import { ListarResponsaveisUseCase } from '../../../usuarios/aplicacao/usuarios.use-cases';
import type { ResponsavelUsuario } from '../../../usuarios/dominio/usuario';
import {
  DefinirEstadoObrigacaoUseCase,
  DefinirResponsavelObrigacaoUseCase,
  ObterPainelCalendarioUseCase,
} from '../../aplicacao/calendario.use-cases';
import {
  acoesDaObrigacao,
  competenciaDaData,
  competenciaValida,
  type AcaoObrigacao,
  type EstadoObrigacao,
  type LinhaCalendario,
  type PainelCalendario,
} from '../../dominio/calendario';
import { hojeIso } from '../../dominio/data-dp';
import { mensagemDeFalhaDp } from '../mensagem-dp';
import { resultadoDesconhecido } from '../aviso-modal-dp';
import type { ErroApi } from '../../../../nucleo/http/erro-api';
import { LeituraSequencial } from '../leitura-sequencial';

export type OpcaoEmpresa = { id: string; nome: string };
export type PilulaEstado = {
  rotulo: string;
  tom: TomPilulaDp;
  forma: FormaPilulaDp;
};
export type LinhaTela = LinhaCalendario & {
  pilula: PilulaEstado;
  acoes: AcaoObrigacao[];
  ocupada: boolean;
};
export type AvisoCalendario = { titulo: string; desconhecido: boolean };

type Alvo = { empresaId: string; competencia: string };
type Confirmacao = (linha: LinhaCalendario) => boolean;

const FALHA_CARREGAR = 'Não foi possível carregar o calendário.';
const FALHA_GRAVAR = 'Não deu para salvar. Tente de novo.';
const NAO_SALVOU = 'A mudança não foi salva. Tente de novo.';
export const FALHA_SEM_CERTEZA =
  'Não sabemos se a mudança foi salva. Confira antes de tentar de novo.';

const PILULA_DO_ESTADO: Record<EstadoObrigacao, PilulaEstado> = {
  A_FAZER: { rotulo: 'A fazer', tom: 'amarelo', forma: 'anel' },
  CONFERIDO: { rotulo: 'Conferida', tom: 'azul', forma: 'cheio' },
  TRANSMITIDO: { rotulo: 'Transmitida', tom: 'oliva', forma: 'quadrado' },
};

/** DP calendário de obrigações: uma empresa e um mês por vez; só a leitura mais recente escreve na tela. */
@Injectable()
export class TelaDpCalendarioService {
  private readonly listarEmpresas = inject(ListarTodasEmpresasUseCase);
  private readonly listarResponsaveis = inject(ListarResponsaveisUseCase);
  private readonly obterPainel = inject(ObterPainelCalendarioUseCase);
  private readonly definirEstado = inject(DefinirEstadoObrigacaoUseCase);
  private readonly definirResponsavel = inject(
    DefinirResponsavelObrigacaoUseCase,
  );
  private readonly leitura = new LeituraSequencial();
  readonly ehAdmin = inject(SessaoStore).ehAdmin;

  readonly carregando = signal(true);
  readonly erro = signal<string | null>(null);
  readonly aviso = signal<AvisoCalendario | null>(null);
  readonly empresas = signal<OpcaoEmpresa[]>([]);
  readonly empresaId = signal<string | null>(null);
  readonly competencia = signal(competenciaDaData(hojeIso()));
  readonly responsaveis = signal<ResponsavelUsuario[]>([]);
  readonly responsaveisIndisponiveis = signal(false);

  private readonly painel = signal<PainelCalendario | null>(null);
  private readonly gravando = signal<ReadonlySet<string>>(new Set());

  readonly semEmpresas = computed(
    () => !this.carregando() && this.empresas().length === 0,
  );

  readonly linhas = computed<LinhaTela[]>(() =>
    (this.painel()?.linhas ?? []).map((linha) => ({
      ...linha,
      pilula: PILULA_DO_ESTADO[linha.estado],
      acoes: acoesDaObrigacao(linha.estado, this.ehAdmin()),
      ocupada: this.gravando().has(linha.codigo),
    })),
  );

  async iniciar(): Promise<void> {
    this.carregando.set(true);
    this.erro.set(null);
    void this.carregarResponsaveis();
    try {
      const empresas = await this.listarEmpresas.executar();
      this.empresas.set(empresas.map(({ id, nome }) => ({ id, nome })));
      this.empresaId.set(empresas[0]?.id ?? null);
    } catch (falha) {
      this.erro.set(mensagemDeErro(falha, FALHA_CARREGAR));
      this.carregando.set(false);
      return;
    }
    await this.carregarPainel();
  }

  escolherEmpresa(id: string): void {
    if (id === this.empresaId()) return;
    this.empresaId.set(id);
    void this.carregarPainel();
  }

  escolherCompetencia(valor: string): void {
    if (!competenciaValida(valor) || valor === this.competencia()) return;
    this.competencia.set(valor);
    void this.carregarPainel();
  }

  recarregar(): void {
    void this.carregarPainel();
  }

  mudarEstado(codigo: string, para: EstadoObrigacao): Promise<void> {
    return this.gravar(
      codigo,
      (alvo) =>
        this.definirEstado.executar(
          alvo.empresaId,
          alvo.competencia,
          codigo,
          para,
        ),
      (linha) => linha.estado === para,
    );
  }

  mudarResponsavel(
    codigo: string,
    responsavelId: string | null,
  ): Promise<void> {
    return this.gravar(
      codigo,
      (alvo) =>
        this.definirResponsavel.executar(
          alvo.empresaId,
          alvo.competencia,
          codigo,
          responsavelId,
        ),
      (linha) => linha.responsavelId === responsavelId,
    );
  }

  /** Valor guardado do responsável: o seletor volta a ele quando a gravação não vale. */
  responsavelDe(codigo: string): string | null {
    return (
      this.painel()?.linhas.find((l) => l.codigo === codigo)?.responsavelId ??
      null
    );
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

  private async carregarPainel(): Promise<void> {
    const marca = this.leitura.iniciar();
    const alvo = this.alvoAtual();
    this.aviso.set(null);
    this.erro.set(null);
    if (!alvo) {
      this.carregando.set(false);
      return;
    }
    this.carregando.set(true);
    try {
      const painel = await this.obterPainel.executar(
        alvo.empresaId,
        alvo.competencia,
      );
      if (!this.leitura.vigente(marca)) return;
      this.painel.set(painel);
      this.gravando.set(new Set());
    } catch (falha) {
      if (!this.leitura.vigente(marca)) return;
      this.painel.set(null);
      this.erro.set(mensagemDeErro(falha, FALHA_CARREGAR));
    } finally {
      if (this.leitura.vigente(marca)) this.carregando.set(false);
    }
  }

  private async carregarResponsaveis(): Promise<void> {
    try {
      this.responsaveis.set(await this.listarResponsaveis.executar());
      this.responsaveisIndisponiveis.set(false);
    } catch {
      this.responsaveisIndisponiveis.set(true);
    }
  }

  /** Grava uma vez. Resultado desconhecido não repete: relê em silêncio e só destrava quando a leitura volta. */
  private async gravar(
    codigo: string,
    operacao: (alvo: Alvo) => Promise<LinhaCalendario>,
    confirmada: Confirmacao,
  ): Promise<void> {
    const alvo = this.alvoAtual();
    if (!alvo || this.gravando().has(codigo)) return;
    this.marcarGravando(codigo, true);
    this.aviso.set(null);
    try {
      const salva = await operacao(alvo);
      if (this.mesmoAlvo(alvo)) this.substituirLinha(salva);
      this.liberar(alvo, codigo);
    } catch (falha) {
      if (!this.mesmoAlvo(alvo)) return;
      if (!resultadoDesconhecido(falha as Partial<ErroApi> | null)) {
        this.liberar(alvo, codigo);
        this.aviso.set({
          titulo: mensagemDeFalhaDp(falha, FALHA_GRAVAR),
          desconhecido: false,
        });
        return;
      }
      this.aviso.set({ titulo: FALHA_SEM_CERTEZA, desconhecido: true });
      await this.conferir(alvo, codigo, confirmada);
    }
  }

  private async conferir(
    alvo: Alvo,
    codigo: string,
    confirmada: Confirmacao,
  ): Promise<void> {
    const marca = this.leitura.iniciar();
    try {
      const painel = await this.obterPainel.executar(
        alvo.empresaId,
        alvo.competencia,
      );
      if (!this.leitura.vigente(marca) || !this.mesmoAlvo(alvo)) return;
      this.painel.set(painel);
      this.liberar(alvo, codigo);
      const linha = painel.linhas.find((l) => l.codigo === codigo);
      this.aviso.set(
        linha && confirmada(linha)
          ? null
          : { titulo: NAO_SALVOU, desconhecido: false },
      );
    } catch {
      // segue bloqueada: o aviso pede para reler a lista
    } finally {
      // esta leitura invalidou uma carga em andamento: sem isto a tela ficaria carregando
      if (this.leitura.vigente(marca)) this.carregando.set(false);
    }
  }

  private liberar(alvo: Alvo, codigo: string): void {
    if (this.mesmoAlvo(alvo)) this.marcarGravando(codigo, false);
  }

  private marcarGravando(codigo: string, ocupada: boolean): void {
    this.gravando.update((atual) => {
      const proximo = new Set(atual);
      if (ocupada) proximo.add(codigo);
      else proximo.delete(codigo);
      return proximo;
    });
  }

  private substituirLinha(salva: LinhaCalendario): void {
    this.painel.update((atual) =>
      atual
        ? {
            ...atual,
            linhas: atual.linhas.map((linha) =>
              linha.codigo === salva.codigo ? salva : linha,
            ),
          }
        : atual,
    );
  }
}
