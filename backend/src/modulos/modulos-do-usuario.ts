import type { Papel } from '@prisma/client';
import { MODULOS, type Modulo } from './modulos.service';

export type EntradaModulosEfetivos = {
  papel: Papel;
  contratados: readonly Modulo[];
  restritos: readonly Modulo[];
};

// Regra pura, sem banco. ADMIN enxerga todos os contratados (nunca e restrito).
// ANALISTA sem linhas de restricao = todos os contratados. Com linhas = interseccao, na ordem de MODULOS.
export function modulosEfetivos({
  papel,
  contratados,
  restritos,
}: EntradaModulosEfetivos): Modulo[] {
  if (papel === 'ADMIN' || restritos.length === 0) return [...contratados];
  const liberados = new Set(restritos);
  return MODULOS.filter((m) => liberados.has(m) && contratados.includes(m));
}
