// Ajuste tardio: registro de batida em competencia ja fechada. Conta dias distintos por vinculo.
export type RegistroTardio = {
  vinculoId: string;
  dia: string;
  competencia: string;
  tipo: string;
};
export type AjustesTardios = {
  porVinculo: ReadonlyMap<string, number>;
  avisos: string[];
};

const TIPO_EXCLUSAO = 'EXCLUIU';

export function resumirAjustesTardios(
  registros: readonly RegistroTardio[],
): AjustesTardios {
  const diasPorVinculo = new Map<string, Set<string>>();
  const exclusaoPorCompetencia = new Map<string, boolean>();
  for (const { vinculoId, dia, competencia, tipo } of registros) {
    const dias = diasPorVinculo.get(vinculoId) ?? new Set<string>();
    dias.add(dia);
    diasPorVinculo.set(vinculoId, dias);
    const exclusao = exclusaoPorCompetencia.get(competencia) ?? false;
    exclusaoPorCompetencia.set(competencia, exclusao || tipo === TIPO_EXCLUSAO);
  }
  const porVinculo = new Map(
    [...diasPorVinculo].map(([vinculoId, dias]) => [vinculoId, dias.size]),
  );
  const avisos = [...exclusaoPorCompetencia]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([competencia, exclusao]) => avisoDe(competencia, exclusao));
  return { porVinculo, avisos };
}

function avisoDe(competencia: string, exclusao: boolean): string {
  const sufixo = exclusao ? ' (inclui exclusão)' : '';
  return `ajuste tardio de ${competencia}: acertar por estorno${sufixo}`;
}

export function aplicarAjustesTardios<T extends { vinculoId: string }>(
  snapshots: readonly T[],
  ajustes: AjustesTardios,
): (T & { ajustesTardios: number })[] {
  return snapshots.map((snapshot) => ({
    ...snapshot,
    ajustesTardios: ajustes.porVinculo.get(snapshot.vinculoId) ?? 0,
  }));
}
