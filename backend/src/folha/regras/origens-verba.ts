import type { CodigoVerba } from './verbas';
import type { SnapshotConsolidado } from './entrada';

export type OrigemVerba = {
  tipo: 'PONTO_DIA' | 'AUSENCIA' | 'AFASTAMENTO';
  vinculoId: string;
  dia?: string;
  id?: string;
};

export type AusenciaDeOrigem = { id: string; inicio: string; fim: string };

export const LIMITE_ORIGENS_POR_VERBA = 100;

// origens: JSON da linha gravada. Ausente ou NULL (linha antiga) vira lista vazia.
export function lerOrigens(valor: unknown): OrigemVerba[] {
  return Array.isArray(valor) ? (valor as OrigemVerba[]) : [];
}

type AusenciaDoLote = AusenciaDeOrigem & { tipo: string };

// Ferias do proprio vinculo, so o id e o periodo (sem especie, abono ou outros dados).
export function feriasDoVinculo(
  ausenciasPorVinculo: ReadonlyMap<string, readonly AusenciaDoLote[]>,
  vinculoId: string,
): AusenciaDeOrigem[] {
  return (ausenciasPorVinculo.get(vinculoId) ?? [])
    .filter((ausencia) => ausencia.tipo === 'FERIAS')
    .map(({ id, inicio, fim }) => ({ id, inicio, fim }));
}

const CODIGOS_DE_HORA_EXTRA: readonly CodigoVerba[] = [
  'HE50',
  'HE100',
  'DSR_HE',
];
const CODIGOS_DE_FERIAS: readonly CodigoVerba[] = [
  'FERIAS',
  'TERCO_FERIAS',
  'ABONO_FERIAS',
];

// Pura: nao faz I/O. ausencias ja chegam so de FERIAS do proprio vinculo (o chamador filtra).
// HE50, HE100 e DSR_HE usam os mesmos dias com hora extra: o snapshot nao separa dia util de folga.
export function origensDaVerba(
  codigo: CodigoVerba,
  snapshot: SnapshotConsolidado,
  ausencias: readonly AusenciaDeOrigem[],
  vinculoId: string,
): OrigemVerba[] {
  if (CODIGOS_DE_HORA_EXTRA.includes(codigo)) {
    return [...snapshot.diasComHe]
      .sort()
      .slice(0, LIMITE_ORIGENS_POR_VERBA)
      .map((dia) => ({ tipo: 'PONTO_DIA', vinculoId, dia }));
  }
  if (CODIGOS_DE_FERIAS.includes(codigo)) {
    return [...ausencias]
      .sort(
        (a, b) => a.inicio.localeCompare(b.inicio) || a.id.localeCompare(b.id),
      )
      .slice(0, LIMITE_ORIGENS_POR_VERBA)
      .map(({ id }) => ({ tipo: 'AUSENCIA', vinculoId, id }));
  }
  return [];
}
