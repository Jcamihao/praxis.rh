export type CompetenciaFechada = { ano: number; mes: number };

const rotulo = (competencia: CompetenciaFechada): string =>
  `${competencia.ano}-${String(competencia.mes).padStart(2, '0')}`;

// Competencia fechada que cobre o dia civil AAAA-MM-DD (AAAA-MM), ou null se o mes do dia nao esta fechado.
export function competenciaFechadaDoDia(
  fechadas: readonly CompetenciaFechada[],
  dia: string,
): string | null {
  const mesDoDia = dia.slice(0, 7);
  return fechadas.map(rotulo).find((mes) => mes === mesDoDia) ?? null;
}
