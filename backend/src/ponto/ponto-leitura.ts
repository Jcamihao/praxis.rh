import { Injectable, UnprocessableEntityException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { diaCivil } from '../comum/datas';
import { SITUACOES_QUE_OCUPAM } from '../ferias/regras';
import { ModulosService } from '../modulos/modulos.service';
import { diaParaData } from './regras/datas-banco';
import { Ausencia, ContextoDias } from './regras/calendario';
import { jornadaDaLinha, Jornada } from './regras/jornada';
import { atrasoNoDia } from './regras/marcacao';
import {
  AvisoDoPeriodo,
  EfeitoDoAviso,
  ajusteDoAviso,
  efeitoDoAvisoOuNada,
} from './regras/aviso-trabalhado';
import { AvisoPrevioRepositorio } from '../pessoas/aviso-previo.repositorio';
import { dentroDoLimiteDeExcecao } from './regras/excecao';
import {
  deltaDoDia,
  MarcacaoDoDia,
  pendenciasDoVinculo,
  saldoDoVinculo,
} from './regras/banco';

type Tx = Prisma.TransactionClient;

// Teto de vinculos numa leitura. Acima disso a resposta seria grande demais: pede filtro por empresa.
export const LIMITE_VINCULOS = 2000;

export type VinculoLinha = {
  id: string;
  empresaClienteId: string;
  dataAdmissao: string;
  dataDesligamento: string | null;
};

// Marcacao lida do banco. observacao continua CIFRADA aqui: so vira texto na hora de responder.
export type MarcacaoLinha = MarcacaoDoDia & {
  id: string;
  vinculoId: string;
  saidaIntervalo: number | null;
  origem: string;
  observacao: string | null;
  atualizadoEm: Date;
};

// Tudo que as regras precisam, lido em lote: o numero de consultas nao cresce com o numero de vinculos.
export type Leitura = {
  vinculos: VinculoLinha[];
  jornadas: Map<string, Jornada>;
  marcacoes: Map<string, Map<string, MarcacaoLinha>>;
  ajustes: Map<string, number>;
  ausencias: Map<string, AusenciaComId[]>;
  // Aviso prévio que comeca ate hoje, por vinculo (um por vinculo). Reduz ou abona dias do banco.
  avisos: Map<string, AvisoDoPeriodo>;
  diasNaoUteis: Set<string>;
  // Empresas com registro por excecao vigente: config ativa E <= 20 vinculos ativos hoje (CLT 74 par. 4o).
  // Acima do limiar o regime nao vale (a lei exige marcacao) e a empresa fica fora deste conjunto.
  empresasExcecao: Set<string>;
};

// Ausencia lida do banco, com o id (a folha usa o id para decifrar a especie).
export type AusenciaComId = Ausencia & { id: string };

export type VisaoVinculo = {
  vinculo: VinculoLinha;
  jornada: Jornada;
  ctx: ContextoDias;
  marcacoes: ReadonlyMap<string, MarcacaoLinha>;
  ajustesMin: number;
  aviso: AvisoDoPeriodo | null;
  // Empresa desta visao esta sob registro por excecao vigente (config ativa e <= 20 hoje).
  presume: boolean;
};

// Filtros de vinculo usados pelo ponto. Admitido depois de hoje nao entra no painel de hoje.
export function vinculosAtivosEm(
  hoje: string,
  empresaClienteId?: string,
): Prisma.VinculoWhereInput {
  return {
    dataAdmissao: { lte: diaParaData(hoje) },
    OR: [
      { dataDesligamento: null },
      { dataDesligamento: { gte: diaParaData(hoje) } },
    ],
    ...(empresaClienteId ? { empresaClienteId } : {}),
  };
}

// Vinculo que tem algum dia dentro da janela [de, ate] (admitido ate ate, desligado depois de de).
export function vinculosNaJanela(
  de: string,
  ate: string,
  empresaClienteId?: string,
): Prisma.VinculoWhereInput {
  return {
    dataAdmissao: { lte: diaParaData(ate) },
    OR: [
      { dataDesligamento: null },
      { dataDesligamento: { gte: diaParaData(de) } },
    ],
    ...(empresaClienteId ? { empresaClienteId } : {}),
  };
}

export function visaoDoVinculo(l: Leitura, v: VinculoLinha): VisaoVinculo {
  return {
    vinculo: v,
    jornada: jornadaDaLinha(l.jornadas.get(v.id) ?? null),
    ctx: {
      diasNaoUteis: l.diasNaoUteis,
      ausencias: l.ausencias.get(v.id) ?? [],
    },
    marcacoes: l.marcacoes.get(v.id) ?? new Map(),
    ajustesMin: l.ajustes.get(v.id) ?? 0,
    aviso: l.avisos.get(v.id) ?? null,
    presume: l.empresasExcecao.has(v.empresaClienteId),
  };
}

// Saldo de um dia trabalhado do vinculo, com o aviso aplicado. Unico calculo de saldo por dia do ponto.
export function deltaDoDiaDo(
  vis: VisaoVinculo,
  dia: string,
  trabalhado: number,
): number {
  return deltaDoDia(
    dia,
    trabalhado,
    vis.jornada,
    vis.ctx,
    ajusteDoAviso(vis.aviso)?.(dia),
  );
}

// Efeito do aviso trabalhado no dia (abono e reducao de 2 h). Usado no atraso e na situacao.
export function efeitoDoDiaDo(vis: VisaoVinculo, dia: string): EfeitoDoAviso {
  return efeitoDoAvisoOuNada(vis.aviso, dia);
}

// Atraso de uma entrada no dia do vinculo. Batida fora do vinculo nao conta, como na folha.
export function atrasoDoDiaDo(
  vis: VisaoVinculo,
  dia: string,
  entrada: number,
): number {
  const { dataAdmissao, dataDesligamento } = vis.vinculo;
  if (
    dia < dataAdmissao ||
    (dataDesligamento !== null && dia > dataDesligamento)
  )
    return 0;
  return atrasoNoDia(entrada, dia, vis.jornada, vis.ctx, vis.aviso);
}

export function saldoBancoDo(vis: VisaoVinculo, hoje: string): number {
  return saldoDoVinculo({
    admissao: vis.vinculo.dataAdmissao,
    desligamento: vis.vinculo.dataDesligamento,
    hoje,
    jornada: vis.jornada,
    ctx: vis.ctx,
    marcacoes: vis.marcacoes.values(),
    ajustesMin: vis.ajustesMin,
    ajusteDoDia: ajusteDoAviso(vis.aviso),
  });
}

export function pendenciasDo(
  vis: VisaoVinculo,
  de: string,
  ate: string,
): string[] {
  return pendenciasDoVinculo({
    de,
    ate,
    admissao: vis.vinculo.dataAdmissao,
    desligamento: vis.vinculo.dataDesligamento,
    jornada: vis.jornada,
    ctx: vis.ctx,
    marcacoes: vis.marcacoes,
    presumeSemRegistro: vis.presume,
    ajusteDoDia: ajusteDoAviso(vis.aviso),
  });
}

// Pendencias da janela de todo o conjunto, do mais recente para o mais antigo (desempate por vinculo).
export function pendenciasDaLeitura(
  l: Leitura,
  de: string,
  ate: string,
): { vinculoId: string; dia: string }[] {
  const itens: { vinculoId: string; dia: string }[] = [];
  for (const v of l.vinculos) {
    for (const dia of pendenciasDo(visaoDoVinculo(l, v), de, ate)) {
      itens.push({ vinculoId: v.id, dia });
    }
  }
  return itens.sort(
    (a, b) =>
      b.dia.localeCompare(a.dia) || a.vinculoId.localeCompare(b.vinculoId),
  );
}

export function paraLinhaMarcacao(row: {
  id: string;
  vinculoId: string;
  dia: Date;
  entrada: number;
  saidaIntervalo: number | null;
  retornoIntervalo: number | null;
  saida: number | null;
  observacao: string | null;
  origem: string;
  atualizadoEm: Date;
}): MarcacaoLinha {
  return {
    id: row.id,
    vinculoId: row.vinculoId,
    dia: diaCivil(row.dia),
    entrada: row.entrada,
    saidaIntervalo: row.saidaIntervalo,
    retornoIntervalo: row.retornoIntervalo,
    saida: row.saida,
    observacao: row.observacao,
    origem: row.origem,
    atualizadoEm: row.atualizadoEm,
  };
}

// Leitura em lote sob o escritorio do contexto (a transacao ja tem o tenant). Consultas fixas: vinculos,
// modulo FERIAS, feriados, jornadas, marcacoes, ajustes, avisos e (so com FERIAS ligado) ausencias.
// Ajustes sem "de" (historico ate um dia) so ganham corte superior quando o chamador pede.
function filtroDeAjustes(
  hoje: string,
  de: string | undefined,
  ajustesAteHoje: boolean,
): { dia?: { gte?: Date; lte: Date } } {
  if (de !== undefined) {
    return { dia: { gte: diaParaData(de), lte: diaParaData(hoje) } };
  }
  return ajustesAteHoje ? { dia: { lte: diaParaData(hoje) } } : {};
}

@Injectable()
export class PontoLeitura {
  constructor(
    private readonly modulos: ModulosService,
    private readonly avisos: AvisoPrevioRepositorio,
  ) {}

  // Atraso do recibo de uma gravacao, que nao carrega a visao do vinculo.
  async atrasoNoVinculo(
    tx: Tx,
    escritorioId: string,
    vinculoId: string,
    dia: string,
    jornada: Jornada,
    entrada: number,
  ): Promise<number> {
    const aviso = await this.avisos.doVinculo(tx, escritorioId, vinculoId);
    const feriado = await tx.diaNaoUtil.findFirst({
      where: { escritorioId, dia: diaParaData(dia) },
      select: { dia: true },
    });
    const ausencias = await this.carregarAusencias(tx, escritorioId, [
      vinculoId,
    ]);
    const ctx = {
      diasNaoUteis: new Set(feriado ? [dia] : []),
      ausencias: ausencias.get(vinculoId) ?? [],
    };
    return atrasoNoDia(entrada, dia, jornada, ctx, aviso);
  }

  async carregarVinculos(
    tx: Tx,
    escritorioId: string,
    vinculoWhere: Prisma.VinculoWhereInput,
  ): Promise<VinculoLinha[]> {
    const brutos = await tx.vinculo.findMany({
      where: { ...vinculoWhere, escritorioId },
      orderBy: [{ dataAdmissao: 'asc' }, { id: 'asc' }],
      take: LIMITE_VINCULOS + 1,
      select: {
        id: true,
        empresaClienteId: true,
        dataAdmissao: true,
        dataDesligamento: true,
      },
    });
    if (brutos.length > LIMITE_VINCULOS) {
      throw new UnprocessableEntityException(
        'muitos vinculos: filtre por empresa',
      );
    }
    return brutos.map((v) => ({
      id: v.id,
      empresaClienteId: v.empresaClienteId,
      dataAdmissao: diaCivil(v.dataAdmissao),
      dataDesligamento: v.dataDesligamento
        ? diaCivil(v.dataDesligamento)
        : null,
    }));
  }

  // Empresas, dentre as dos vinculos lidos, com registro por excecao VIGENTE hoje: config ativa e
  // <= 20 vinculos ativos na empresa (CLT art. 74 par. 4o). Uma consulta de config + um groupBy,
  // sem depender do numero de vinculos. A contagem e da empresa inteira (nao do filtro da leitura).
  private async empresasComExcecaoVigente(
    tx: Tx,
    escritorioId: string,
    vinculos: VinculoLinha[],
    hoje: string,
  ): Promise<Set<string>> {
    const empresasLidas = [...new Set(vinculos.map((v) => v.empresaClienteId))];
    if (empresasLidas.length === 0) return new Set();
    const configs = await tx.configPontoExcecao.findMany({
      where: {
        escritorioId,
        empresaClienteId: { in: empresasLidas },
        ativo: true,
      },
      select: { empresaClienteId: true },
    });
    if (configs.length === 0) return new Set();
    const configuradas = configs.map((c) => c.empresaClienteId);
    const porEmpresa = await tx.vinculo.groupBy({
      by: ['empresaClienteId'],
      where: {
        escritorioId,
        empresaClienteId: { in: configuradas },
        ...vinculosAtivosEm(hoje),
      },
      _count: { _all: true },
    });
    const ativos = new Map(
      porEmpresa.map((g) => [g.empresaClienteId, g._count._all]),
    );
    return new Set(
      configuradas
        .filter((id) => dentroDoLimiteDeExcecao(ativos.get(id) ?? 0))
        .values(),
    );
  }

  async carregar(
    tx: Tx,
    escritorioId: string,
    vinculoWhere: Prisma.VinculoWhereInput,
    hoje: string,
    de?: string,
    ajustesAteHoje = false,
  ): Promise<Leitura> {
    const vinculos = await this.carregarVinculos(
      tx,
      escritorioId,
      vinculoWhere,
    );
    const feriados = await tx.diaNaoUtil.findMany({
      where: {
        escritorioId,
        ...(de === undefined
          ? {}
          : { dia: { gte: diaParaData(de), lte: diaParaData(hoje) } }),
      },
      select: { dia: true },
    });
    const leitura: Leitura = {
      vinculos,
      jornadas: new Map(),
      marcacoes: new Map(),
      ajustes: new Map(),
      ausencias: new Map(),
      avisos: new Map(),
      diasNaoUteis: new Set(feriados.map((f) => diaCivil(f.dia))),
      empresasExcecao: await this.empresasComExcecaoVigente(
        tx,
        escritorioId,
        vinculos,
        hoje,
      ),
    };
    const ids = vinculos.map((v) => v.id);
    if (ids.length === 0) return leitura;

    const jornadas = await tx.jornadaVinculo.findMany({
      where: { escritorioId, vinculoId: { in: ids } },
      select: {
        vinculoId: true,
        entradaPrevistaMin: true,
        jornadaDiariaMin: true,
        diasUteis: true,
      },
    });
    for (const j of jornadas) leitura.jornadas.set(j.vinculoId, j);

    const marcacoes = await tx.marcacaoPonto.findMany({
      where: {
        escritorioId,
        vinculoId: { in: ids },
        dia: {
          gte: de === undefined ? undefined : diaParaData(de),
          lte: diaParaData(hoje),
        },
      },
      select: {
        id: true,
        vinculoId: true,
        dia: true,
        entrada: true,
        saidaIntervalo: true,
        retornoIntervalo: true,
        saida: true,
        observacao: true,
        origem: true,
        atualizadoEm: true,
      },
    });
    for (const row of marcacoes) {
      const linha = paraLinhaMarcacao(row);
      const porDia =
        leitura.marcacoes.get(row.vinculoId) ??
        new Map<string, MarcacaoLinha>();
      porDia.set(linha.dia, linha);
      leitura.marcacoes.set(row.vinculoId, porDia);
    }

    const ajustes = await tx.ajusteBancoHoras.groupBy({
      by: ['vinculoId'],
      where: {
        escritorioId,
        vinculoId: { in: ids },
        ...filtroDeAjustes(hoje, de, ajustesAteHoje),
      },
      _sum: { minutos: true },
    });
    for (const a of ajustes) {
      leitura.ajustes.set(a.vinculoId, a._sum.minutos ?? 0);
    }

    leitura.ausencias = await this.carregarAusencias(
      tx,
      escritorioId,
      ids,
      de === undefined ? undefined : { de, ate: hoje },
    );
    leitura.avisos = await this.avisos.doVinculosAtePeriodo(
      tx,
      escritorioId,
      ids,
      { ate: hoje },
    );
    return leitura;
  }

  // Escala de cada vinculo (default quando nao ha jornada cadastrada) e feriados/pontes do escritorio no intervalo.
  async carregarEscalas(
    tx: Tx,
    escritorioId: string,
    ids: string[],
    de: string,
    ate: string,
  ): Promise<{ jornadas: Map<string, Jornada>; diasNaoUteis: Set<string> }> {
    const linhas = await tx.jornadaVinculo.findMany({
      where: { escritorioId, vinculoId: { in: ids } },
      select: {
        vinculoId: true,
        entradaPrevistaMin: true,
        jornadaDiariaMin: true,
        diasUteis: true,
      },
    });
    const porVinculo = new Map(linhas.map((l) => [l.vinculoId, l]));
    const feriados = await tx.diaNaoUtil.findMany({
      where: {
        escritorioId,
        dia: { gte: diaParaData(de), lte: diaParaData(ate) },
      },
      select: { dia: true },
    });
    return {
      jornadas: new Map(
        ids.map((id) => [id, jornadaDaLinha(porVinculo.get(id) ?? null)]),
      ),
      diasNaoUteis: new Set(feriados.map((f) => diaCivil(f.dia))),
    };
  }

  async carregarAusencias(
    tx: Tx,
    escritorioId: string,
    ids: string[],
    periodo?: { de: string; ate: string },
  ): Promise<Map<string, AusenciaComId[]>> {
    const porVinculo = new Map<string, AusenciaComId[]>();
    if (
      !ids.length ||
      !(await this.modulos.estaAtivo(tx, escritorioId, 'FERIAS'))
    ) {
      return porVinculo;
    }
    const ausencias = await tx.ausencia.findMany({
      where: {
        escritorioId,
        vinculoId: { in: ids },
        ...(periodo === undefined
          ? { situacao: { not: 'CANCELADA' } }
          : {
              situacao: { in: SITUACOES_QUE_OCUPAM },
              inicio: { lte: diaParaData(periodo.ate) },
              fim: { gte: diaParaData(periodo.de) },
            }),
      },
      select: {
        id: true,
        vinculoId: true,
        tipo: true,
        inicio: true,
        fim: true,
        abonoDias: true,
        situacao: true,
      },
      orderBy: [{ inicio: 'asc' }, { id: 'asc' }],
    });
    for (const ausencia of ausencias) {
      const lista = porVinculo.get(ausencia.vinculoId) ?? [];
      lista.push({
        id: ausencia.id,
        tipo: ausencia.tipo,
        inicio: diaCivil(ausencia.inicio),
        fim: diaCivil(ausencia.fim),
        abonoDias: ausencia.abonoDias,
        situacao: ausencia.situacao,
      });
      porVinculo.set(ausencia.vinculoId, lista);
    }
    return porVinculo;
  }
}
