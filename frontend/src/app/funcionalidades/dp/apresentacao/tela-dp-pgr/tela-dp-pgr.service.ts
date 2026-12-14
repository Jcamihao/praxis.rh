import { computed, inject, Injectable, signal } from '@angular/core';
import { mensagemDeErro } from '../../../../compartilhado/mensagem-erro';
import { SessaoStore } from '../../../auth/aplicacao/sessao.store';
import {
  CarregarPgrDasEmpresasUseCase,
  RegistrarPgrUseCase,
} from '../../aplicacao/pgr.use-cases';
import type { FormularioPgr } from '../../dominio/formularios/formulario-pgr';
import {
  dataDeAtualizacaoPgr,
  rotuloCargoPgr,
  type GrauRisco,
  type PgrDto,
} from '../../dominio/pgr';
import { avisoDeFalhaGravacao, type AvisoModalDp } from '../aviso-modal-dp';
import type { OpcaoEmpresaPgr } from '../dialogo-pgr/dialogo-pgr';

export type LinhaPgr = {
  id: string;
  empresaClienteId: string;
  empresa: string;
  cargo: string;
  atualizadoEm: string;
  risco: GrauRisco;
};

const EMPRESA_DESCONHECIDA = 'Empresa';
const FALHA_CARREGAR = 'Não foi possível carregar o PGR.';
const FALHA_SALVAR = 'Não deu para salvar. Tente de novo.';

/** DP5 PGR (só ADMIN): lista de programas de todas as empresas e o modal de novo PGR. */
@Injectable()
export class TelaDpPgrService {
  private readonly carregar = inject(CarregarPgrDasEmpresasUseCase);
  private readonly registrar = inject(RegistrarPgrUseCase);
  private readonly ehAdmin = inject(SessaoStore).ehAdmin;

  /** Analista não chama a API de PGR: a tela só explica. */
  readonly negado = computed(() => !this.ehAdmin());
  readonly carregando = signal(true);
  readonly erro = signal<string | null>(null);
  readonly aviso = signal<string | null>(null);
  readonly ilegiveis = signal(0);
  readonly empresasComFalha = signal(0);
  readonly modalAberto = signal(false);
  readonly salvando = signal(false);
  readonly avisoModal = signal<AvisoModalDp | null>(null);

  private readonly nomeDaEmpresa = signal(new Map<string, string>());
  private readonly itens = signal<PgrDto[]>([]);

  readonly opcoesEmpresa = computed<OpcaoEmpresaPgr[]>(() =>
    [...this.nomeDaEmpresa()]
      .map(([id, nome]) => ({ id, nome }))
      .sort((a, b) => a.nome.localeCompare(b.nome)),
  );
  readonly total = computed(() => this.itens().length);
  readonly linhas = computed<LinhaPgr[]>(() =>
    this.itens()
      .map((pgr) => this.linhaDe(pgr))
      .sort(
        (a, b) =>
          a.empresa.localeCompare(b.empresa) || a.cargo.localeCompare(b.cargo),
      ),
  );

  async iniciar(): Promise<void> {
    this.erro.set(null);
    if (this.negado()) {
      this.carregando.set(false);
      return;
    }
    this.carregando.set(true);
    try {
      const dados = await this.carregar.executar();
      this.nomeDaEmpresa.set(dados.nomeDaEmpresa);
      this.itens.set(dados.itens);
      this.ilegiveis.set(dados.ilegiveis);
      this.empresasComFalha.set(dados.empresasComFalha);
    } catch (falha) {
      this.erro.set(mensagemDeErro(falha, FALHA_CARREGAR));
    } finally {
      this.carregando.set(false);
    }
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
  async registrarPgr(formulario: FormularioPgr): Promise<void> {
    this.salvando.set(true);
    this.avisoModal.set(null);
    try {
      const cargo = formulario.cargo.trim();
      const recibo = await this.registrar.executar({
        empresaClienteId: formulario.empresaClienteId,
        ...(cargo ? { cargo } : {}),
        risco: formulario.risco as GrauRisco,
        agentes: formulario.agentes.trim(),
      });
      this.itens.update((atual) => [recibo, ...atual]);
      this.modalAberto.set(false);
      this.aviso.set('PGR salvo.');
    } catch (falha) {
      this.avisoModal.set(avisoDeFalhaGravacao(falha, FALHA_SALVAR));
    } finally {
      this.salvando.set(false);
    }
  }

  /** Releitura silenciosa: falha aqui não vira erro de tela. */
  private async atualizarLista(): Promise<void> {
    try {
      const dados = await this.carregar.executar();
      this.nomeDaEmpresa.set(dados.nomeDaEmpresa);
      this.itens.set(dados.itens);
      this.ilegiveis.set(dados.ilegiveis);
      this.empresasComFalha.set(dados.empresasComFalha);
    } catch {
      // a lista que a tela já mostra continua valendo
    }
  }

  private linhaDe(pgr: PgrDto): LinhaPgr {
    return {
      id: pgr.id,
      empresaClienteId: pgr.empresaClienteId,
      empresa:
        this.nomeDaEmpresa().get(pgr.empresaClienteId) ?? EMPRESA_DESCONHECIDA,
      cargo: rotuloCargoPgr(pgr.cargo),
      atualizadoEm: dataDeAtualizacaoPgr(pgr.atualizadoEm),
      risco: pgr.risco,
    };
  }
}
