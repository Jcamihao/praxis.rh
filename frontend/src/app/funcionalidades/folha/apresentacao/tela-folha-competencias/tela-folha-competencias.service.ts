import { computed, inject, Injectable, signal } from '@angular/core';
import { Router } from '@angular/router';
import {
  mensagemDeFalha,
  mensagemDeErro,
} from '../../../../compartilhado/mensagem-erro';
import { ListarEmpresasUseCase } from '../../../empresas/aplicacao/listar-empresas.use-case';
import type { Empresa } from '../../../empresas/dominio/empresa';
import {
  AbrirCompetenciaUseCase,
  ListarCompetenciasUseCase,
} from '../../aplicacao/folha.use-cases';
import {
  acaoDoMes,
  corEstado,
  mesesDoAno,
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
  private readonly listarEmpresas = inject(ListarEmpresasUseCase);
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

  readonly meses = computed<LinhaMesFolha[]>(() =>
    mesesDoAno(this.competencias()).map((mes) => ({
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
  readonly abertas = computed(
    () =>
      this.competencias().filter(
        (c) => c.estado === 'ABERTA' || c.estado === 'CONSOLIDADA',
      ).length,
  );

  async iniciar(): Promise<void> {
    this.carregando.set(true);
    this.erro.set(null);
    try {
      const pagina = await this.listarEmpresas.executar(1, 100);
      this.empresas.set(pagina.itens);
      this.empresaId.set(pagina.itens[0]?.id ?? null);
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
