import { NotFoundException } from '@nestjs/common';
import { diaCivil } from '../../comum/datas';
import { type Tx } from '../ausencia-base';
import { ModulosService } from '../../modulos/modulos.service';
import { verificarBloqueioAusencia } from '../bloqueio-saude';
import { SITUACOES_QUE_OCUPAM } from '../regras';
import {
  LinhaFeriasColetivas,
  periodoDaColetiva,
  SELECAO_FERIAS_COLETIVAS,
} from './coletiva-dto';
import {
  planejarColetiva,
  PlanoColetiva,
  VinculoParaPlano,
} from './planejamento';
import { classificarVinculo, PeriodoColetivo } from './regras-coletivas';

export const LIMITE_LISTA_COLETIVAS = 200;

const NAO_ENCONTRADO = 'nao encontrado';

// Empresa e campanha travadas (FOR NO KEY UPDATE) antes de contar ou gravar: duas acoes na mesma campanha se serializam.
// Empresa ou campanha de outro escritorio = 404 generico (a RLS ja esconde a linha).
export async function travarEmpresa(
  tx: Tx,
  escritorioId: string,
  empresaClienteId: string,
): Promise<void> {
  const linhas = await tx.$queryRaw<{ id: string }[]>`
    SELECT "id" FROM "EmpresaCliente"
    WHERE "id" = ${empresaClienteId} AND "escritorioId" = ${escritorioId}
    FOR NO KEY UPDATE`;
  if (linhas.length === 0) throw new NotFoundException(NAO_ENCONTRADO);
}

export async function exigirEmpresa(
  tx: Tx,
  escritorioId: string,
  empresaClienteId: string,
): Promise<void> {
  const empresa = await tx.empresaCliente.findFirst({
    where: { id: empresaClienteId, escritorioId },
    select: { id: true },
  });
  if (!empresa) throw new NotFoundException(NAO_ENCONTRADO);
}

export async function travarCampanha(
  tx: Tx,
  escritorioId: string,
  id: string,
): Promise<LinhaFeriasColetivas> {
  const linhas = await tx.$queryRaw<{ id: string }[]>`
    SELECT "id" FROM "FeriasColetivas"
    WHERE "id" = ${id} AND "escritorioId" = ${escritorioId}
    FOR NO KEY UPDATE`;
  if (linhas.length === 0) throw new NotFoundException(NAO_ENCONTRADO);
  return lerCampanha(tx, escritorioId, id);
}

export async function lerCampanha(
  tx: Tx,
  escritorioId: string,
  id: string,
): Promise<LinhaFeriasColetivas> {
  const linha = await tx.feriasColetivas.findFirst({
    where: { id, escritorioId },
    select: SELECAO_FERIAS_COLETIVAS,
  });
  if (!linha) throw new NotFoundException(NAO_ENCONTRADO);
  return linha;
}

// Candidatos = vinculos da empresa que ainda nao tinham saido antes do inicio. Quem entrou depois ou saiu no meio vem como INELEGIVEL.
export async function candidatosDaColetiva(
  tx: Tx,
  escritorioId: string,
  campanha: LinhaFeriasColetivas,
): Promise<VinculoParaPlano[]> {
  const linhas = await tx.vinculo.findMany({
    where: {
      escritorioId,
      empresaClienteId: campanha.empresaClienteId,
      OR: [
        { dataDesligamento: null },
        { dataDesligamento: { gte: campanha.inicio } },
      ],
    },
    select: {
      id: true,
      empresaClienteId: true,
      dataAdmissao: true,
      dataDesligamento: true,
    },
    orderBy: { id: 'asc' },
  });
  return linhas.map((l) => ({
    id: l.id,
    empresaClienteId: l.empresaClienteId,
    dataAdmissao: diaCivil(l.dataAdmissao),
    dataDesligamento: l.dataDesligamento ? diaCivil(l.dataDesligamento) : null,
  }));
}

// Trava os vinculos candidatos na mesma ordem (evita deadlock) para que nenhuma ausencia individual entre no meio.
export async function travarVinculos(
  tx: Tx,
  escritorioId: string,
  ids: string[],
): Promise<void> {
  if (ids.length === 0) return;
  await tx.$queryRaw`
    SELECT "id" FROM "Vinculo"
    WHERE "escritorioId" = ${escritorioId} AND "id" = ANY(${ids}::text[])
    ORDER BY "id"
    FOR NO KEY UPDATE`;
}

// Vinculos elegiveis (ainda sem a ausencia desta campanha) que o DP barra: afastamento em andamento no periodo.
// Mesma regra das ausencias individuais; sem o modulo DP no escritorio nada e barrado.
async function bloqueadosPeloDp(
  tx: Tx,
  modulos: ModulosService,
  escritorioId: string,
  campanha: LinhaFeriasColetivas,
  candidatos: VinculoParaPlano[],
  jaAplicados: ReadonlySet<string>,
): Promise<Set<string>> {
  const periodo = periodoDaColetiva(campanha);
  const bloqueados = new Set<string>();
  for (const candidato of candidatos) {
    if (jaAplicados.has(candidato.id)) continue;
    if (classificarVinculo(candidato, periodo) === 'INELEGIVEL') continue;
    const { bloqueio } = await verificarBloqueioAusencia(
      tx,
      modulos,
      escritorioId,
      candidato.id,
      'FERIAS',
      periodo,
    );
    if (bloqueio) bloqueados.add(candidato.id);
  }
  return bloqueados;
}

// Plano lido sob os locks: ausencias que ocupam cada candidato e quais ja foram geradas por esta campanha.
export async function planoDaColetiva(
  tx: Tx,
  modulos: ModulosService,
  escritorioId: string,
  campanha: LinhaFeriasColetivas,
  candidatos: VinculoParaPlano[],
): Promise<PlanoColetiva> {
  const ids = candidatos.map((c) => c.id);
  const ocupadas =
    ids.length === 0
      ? []
      : await tx.ausencia.findMany({
          where: {
            escritorioId,
            vinculoId: { in: ids },
            situacao: { in: SITUACOES_QUE_OCUPAM },
          },
          select: {
            vinculoId: true,
            inicio: true,
            fim: true,
            feriasColetivasId: true,
          },
        });
  const ocupacoes = new Map<string, PeriodoColetivo[]>();
  const jaAplicados = new Set<string>();
  for (const ausencia of ocupadas) {
    const periodo = {
      inicio: diaCivil(ausencia.inicio),
      fim: diaCivil(ausencia.fim),
    };
    ocupacoes.set(ausencia.vinculoId, [
      ...(ocupacoes.get(ausencia.vinculoId) ?? []),
      periodo,
    ]);
    if (ausencia.feriasColetivasId === campanha.id) {
      jaAplicados.add(ausencia.vinculoId);
    }
  }
  return planejarColetiva(
    {
      ...periodoDaColetiva(campanha),
      empresaClienteId: campanha.empresaClienteId,
    },
    candidatos,
    ocupacoes,
    jaAplicados,
    campanha.situacao !== 'APLICADA',
    await bloqueadosPeloDp(
      tx,
      modulos,
      escritorioId,
      campanha,
      candidatos,
      jaAplicados,
    ),
  );
}
