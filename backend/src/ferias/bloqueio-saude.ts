import { diaCivil } from '../comum/datas';
import { bloqueioParaAusencia } from '../dp/regras/bloqueios';
import { ModulosService } from '../modulos/modulos.service';
import { ausenciasQueOcupam, type Tx } from './ausencia-base';

// Consulta compartilhada dos choke points de ausencia (plano fase 2, task 11): leitura
// direta de tx.afastamento — o modulo FERIAS nao importa o DP, so a regra pura. Escritorio
// sem DP fica inerte (comportamento da fase 1). exclusaoId: a propria linha em edicao nao
// conflita consigo mesma.
const TIPOS_BLOQUEAVEIS = ['FERIAS', 'ATESTADO', 'LICENCA'] as const;

export async function verificarBloqueioAusencia(
  tx: Tx,
  modulos: ModulosService,
  escritorioId: string,
  vinculoId: string,
  tipo: string,
  periodo: { inicio: string; fim: string | null },
  exclusaoId?: string,
): Promise<{ bloqueio: string | null; alerta: string | null }> {
  const tipoBloqueavel = (TIPOS_BLOQUEAVEIS as readonly string[]).includes(
    tipo,
  );
  if (!tipoBloqueavel || !(await modulos.estaAtivo(tx, escritorioId, 'DP'))) {
    return { bloqueio: null, alerta: null };
  }
  const [afastamentos, ferias] = await Promise.all([
    tx.afastamento.findMany({
      where: {
        escritorioId,
        vinculoId,
        OR: [
          { fim: null },
          { fim: { gte: new Date(`${periodo.inicio}T00:00:00Z`) } },
        ],
      },
      select: { inicio: true, fim: true },
    }),
    tx.ausencia.findMany({
      where: {
        escritorioId,
        vinculoId,
        tipo: 'FERIAS',
        situacao: 'REGISTRADA',
        ...(exclusaoId === undefined ? {} : { id: { not: exclusaoId } }),
      },
      select: { inicio: true, fim: true },
    }),
  ]);
  return bloqueioParaAusencia(
    tipo as 'FERIAS' | 'ATESTADO' | 'LICENCA',
    periodo,
    afastamentos.map((a) => ({
      inicio: diaCivil(a.inicio),
      fim: a.fim === null ? null : diaCivil(a.fim),
    })),
    ferias.map((f) => ({
      inicio: diaCivil(f.inicio),
      fim: diaCivil(f.fim),
    })),
  );
}

// Sobreposicao da fase 1 com o DP ligado (plano fase 2, task 11): a sobreposicao generalizada
// entre ausencias cede para o par ferias x atestado/licenca, que vira alerta + pendencia (a
// regra e matizada). Os outros pares (atestado x atestado, ferias x ferias) seguem barrados
// como sempre; sem DP a lista volta inteira.
export async function outrasParaSobreposicao(
  tx: Tx,
  modulos: ModulosService,
  escritorioId: string,
  vinculoId: string,
  tipo: string,
): Promise<Awaited<ReturnType<typeof ausenciasQueOcupam>>> {
  const todas = await ausenciasQueOcupam(tx, escritorioId, vinculoId);
  if (!(await modulos.estaAtivo(tx, escritorioId, 'DP'))) return todas;
  if (tipo === 'FERIAS') {
    return todas.filter((o) => o.tipo !== 'ATESTADO' && o.tipo !== 'LICENCA');
  }
  if (tipo === 'ATESTADO' || tipo === 'LICENCA') {
    return todas.filter((o) => o.tipo !== 'FERIAS');
  }
  return todas;
}
