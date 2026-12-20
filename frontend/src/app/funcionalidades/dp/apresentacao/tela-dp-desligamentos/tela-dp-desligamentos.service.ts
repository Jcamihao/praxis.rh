import { computed, inject, Injectable, signal } from '@angular/core';
import { mensagemDeErro } from '../../../../compartilhado/mensagem-erro';
import { ListarTodasEmpresasUseCase } from '../../../empresas/aplicacao/listar-todas-empresas.use-case';
import { ListarDesligamentosUseCase } from '../../aplicacao/desligamentos.use-cases';
import {
  rotuloMotivo,
  type PainelDesligamentos,
  type ProcessoDesligamento,
} from '../../dominio/desligamento';
import { LeituraSequencial } from '../leitura-sequencial';
import {
  pilulaDaSituacao,
  type PilulaSituacao,
} from '../pilula-situacao-desligamento';

export type OpcaoEmpresa = { id: string; nome: string };
export type LinhaTela = ProcessoDesligamento & {
  pilula: PilulaSituacao;
  motivoRotulo: string;
};

const FALHA_CARREGAR = 'Não foi possível carregar os desligamentos.';

/** DP desligamentos: uma empresa por vez; só a leitura mais recente escreve na tela. */
@Injectable()
export class TelaDpDesligamentosService {
  private readonly listarEmpresas = inject(ListarTodasEmpresasUseCase);
  private readonly listarPainel = inject(ListarDesligamentosUseCase);
  private readonly leitura = new LeituraSequencial();

  readonly carregando = signal(true);
  readonly erro = signal<string | null>(null);
  readonly empresas = signal<OpcaoEmpresa[]>([]);
  readonly empresaId = signal<string | null>(null);
  private readonly painel = signal<PainelDesligamentos | null>(null);

  readonly semEmpresas = computed(
    () => !this.carregando() && this.empresas().length === 0,
  );
  readonly truncado = computed(() => this.painel()?.truncado ?? false);
  readonly linhas = computed<LinhaTela[]>(() =>
    (this.painel()?.itens ?? []).map((linha) => ({
      ...linha,
      pilula: pilulaDaSituacao(linha),
      motivoRotulo: rotuloMotivo(linha.motivo),
    })),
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
    await this.carregarPainel();
  }

  escolherEmpresa(id: string): void {
    if (id === this.empresaId()) return;
    this.empresaId.set(id);
    void this.carregarPainel();
  }

  recarregar(): void {
    void this.carregarPainel();
  }

  private async carregarPainel(): Promise<void> {
    const marca = this.leitura.iniciar();
    const empresaId = this.empresaId();
    this.erro.set(null);
    if (!empresaId) {
      this.painel.set(null);
      this.carregando.set(false);
      return;
    }
    this.carregando.set(true);
    try {
      const painel = await this.listarPainel.executar(empresaId);
      if (!this.leitura.vigente(marca)) return;
      this.painel.set(painel);
    } catch (falha) {
      if (!this.leitura.vigente(marca)) return;
      this.painel.set(null);
      this.erro.set(mensagemDeErro(falha, FALHA_CARREGAR));
    } finally {
      if (this.leitura.vigente(marca)) this.carregando.set(false);
    }
  }
}
