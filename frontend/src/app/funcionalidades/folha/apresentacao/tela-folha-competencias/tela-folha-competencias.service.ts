import { computed, inject, Injectable, signal } from '@angular/core';
import { Router } from '@angular/router';
import {
  mensagemDeFalha,
  mensagemDeErro,
} from '../../../../compartilhado/mensagem-erro';
import { ListarTodasEmpresasUseCase } from '../../../empresas/aplicacao/listar-todas-empresas.use-case';
import type { Empresa } from '../../../empresas/dominio/empresa';
import {
  AbrirCompetenciaUseCase,
  ListarCompetenciasUseCase,
} from '../../aplicacao/folha.use-cases';
import {
  acaoDoMes,
  corEstado,
  mesesDoAno as mesesComCompetencia,
  nomeMes,
  rotuloEstado,
  type AcaoMes,
  type Competencia,
  type MesDoAno,
} from '../../dominio/folha';

export type LinhaMesFolha = MesDoAno & {
  acao: AcaoMes;
  estadoRotulo: string | null;
  cor: string | null;
  cadeado: boolean;
  primaria: boolean;
  ocupado: boolean;
};

const ANO_ATUAL = new Date().getFullYear();

@Injectable()
export class TelaFolhaCompetenciasService {
  private readonly listar = inject(ListarCompetenciasUseCase);
  private readonly abrir = inject(AbrirCompetenciaUseCase);
  private readonly listarEmpresas = inject(ListarTodasEmpresasUseCase);
  private readonly roteador = inject(Router);

  readonly carregando = signal(true);
  readonly erro = signal<string | null>(null);
  readonly aviso = signal<string | null>(null);
  readonly avisoErro = signal(false);
  readonly empresas = signal<Empresa[]>([]);
  readonly empresaId = signal<string | null>(null);
  readonly ano = signal(ANO_ATUAL);
  readonly competencias = signal<Competencia[]>([]);
  readonly mesOcupado = signal<number | null>(null);
  readonly anos = [ANO_ATUAL - 1, ANO_ATUAL];
  readonly modalAberto = signal(false);
  readonly criando = signal(false);
  readonly erroModal = signal<string | null>(null);

  readonly empresaNome = computed(
    () => this.empresas().find((e) => e.id === this.empresaId())?.nome ?? '',
  );
  readonly mesesDoAno = computed(() =>
    Array.from({ length: 12 }, (_, i) => i + 1),
  );
  /** Primeiro mês sem competência (o protótipo sugere o próximo a criar). */
  readonly mesSugerido = computed(
    () =>
      this.meses().find((mes) => !mes.competencia)?.mes ??
      this.meses()[this.meses().length - 1].mes,
  );

  readonly meses = computed<LinhaMesFolha[]>(() =>
    mesesComCompetencia(this.competencias()).map((mes) => ({
      ...mes,
      acao: acaoDoMes(mes.competencia),
      estadoRotulo: mes.competencia
        ? rotuloEstado(mes.competencia.estado)
        : null,
      cor: mes.competencia ? corEstado(mes.competencia.estado) : null,
      cadeado: mes.competencia?.estado === 'FECHADA',
      primaria: !!mes.competencia && mes.competencia.estado !== 'FECHADA',
      ocupado: this.mesOcupado() === mes.mes,
    })),
  );

  readonly fechadas = computed(
    () => this.competencias().filter((c) => c.estado === 'FECHADA').length,
  );
  readonly calculadas = computed(
    () => this.competencias().filter((c) => c.estado === 'CALCULADA').length,
  );
  /** Meses já vencidos (até o atual, no ano corrente) sem competência criada. */
  readonly semCompetencia = computed(() => {
    const limite = this.ano() === ANO_ATUAL ? new Date().getMonth() + 1 : 12;
    return this.meses().filter((m) => m.mes <= limite && !m.competencia).length;
  });
  readonly abertas = computed(
    () =>
      this.competencias().filter(
        (c) => c.estado === 'ABERTA' || c.estado === 'CONSOLIDADA',
      ).length,
  );

  /** `empresaClienteId` vem da consulta (link "Folha por empresa" do Início); sem ela ou sem match, a primeira empresa. */
  async iniciar(empresaClienteId?: string | null): Promise<void> {
    this.carregando.set(true);
    this.erro.set(null);
    try {
      const empresas = await this.listarEmpresas.executar();
      this.empresas.set(empresas);
      const alvo = empresas.find((e) => e.id === empresaClienteId);
      this.empresaId.set(alvo?.id ?? empresas[0]?.id ?? null);
      await this.carregarCompetencias();
    } catch (falha) {
      this.erro.set(
        mensagemDeErro(falha, 'Não foi possível carregar as competências.'),
      );
    } finally {
      this.carregando.set(false);
    }
  }

  async escolherEmpresa(id: string): Promise<void> {
    this.empresaId.set(id);
    await this.recarregar();
  }

  async escolherAno(ano: number): Promise<void> {
    this.ano.set(ano);
    await this.recarregar();
  }

  async recarregar(): Promise<void> {
    this.carregando.set(true);
    try {
      await this.carregarCompetencias();
      this.erro.set(null);
    } catch (falha) {
      this.erro.set(
        mensagemDeErro(falha, 'Não foi possível carregar as competências.'),
      );
    } finally {
      this.carregando.set(false);
    }
  }

  /** Mês sem competência: cria e fica na lista. Mês com competência: abre a tela dela. */
  async acionar(linha: LinhaMesFolha): Promise<void> {
    if (linha.competencia) {
      await this.roteador.navigate(
        ['/folha/competencias', linha.competencia.id],
        {
          queryParams: this.parametrosDaCompetencia(),
        },
      );
      return;
    }
    const empresa = this.empresaId();
    if (!empresa) return;
    this.mesOcupado.set(linha.mes);
    this.aviso.set(null);
    try {
      await this.abrir.executar(empresa, this.ano(), linha.mes);
      await this.carregarCompetencias();
      this.avisoErro.set(false);
      this.aviso.set(`Competência de ${linha.nome.toLowerCase()} criada.`);
    } catch (falha) {
      this.avisoErro.set(true);
      this.aviso.set(
        mensagemDeFalha(falha, 'Não foi possível criar a competência.'),
      );
    } finally {
      this.mesOcupado.set(null);
    }
  }

  abrirModal(): void {
    this.erroModal.set(null);
    this.modalAberto.set(true);
  }

  fecharModal(): void {
    this.modalAberto.set(false);
  }

  async criarCompetencia(mes: number): Promise<void> {
    const empresa = this.empresaId();
    if (!empresa) return;
    if (this.competencias().some((c) => c.mes === mes)) {
      this.erroModal.set('Essa competência já existe.');
      return;
    }
    this.criando.set(true);
    this.erroModal.set(null);
    try {
      await this.abrir.executar(empresa, this.ano(), mes);
      this.modalAberto.set(false);
      await this.carregarCompetencias();
      this.avisoErro.set(false);
      this.aviso.set(`Competência de ${nomeMes(mes).toLowerCase()} criada.`);
    } catch (falha) {
      this.erroModal.set(
        mensagemDeFalha(falha, 'Não foi possível criar a competência.'),
      );
    } finally {
      this.criando.set(false);
    }
  }

  parametrosDaCompetencia(): Record<string, string> {
    return {
      empresaClienteId: this.empresaId() ?? '',
      ano: String(this.ano()),
    };
  }

  private async carregarCompetencias(): Promise<void> {
    const empresa = this.empresaId();
    if (!empresa) {
      this.competencias.set([]);
      return;
    }
    this.competencias.set(await this.listar.executar(empresa, this.ano()));
  }
}
