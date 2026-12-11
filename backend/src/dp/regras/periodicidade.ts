// Escolha da periodicidade do periodico NR-7 (design fase 2, task 2). Motor puro: sem Prisma,
// sem relogio interno — a data-base sempre entra por parametro.
// Tabela global (TabelaPeriodicidade) + override por empresa (PeriodicidadeOverride, task 7):
// vigentes (vigenteDesde <= dataBase) competem; a mais recente vence; empate de vigencia decide
// por codigo ascendente para o resultado ser deterministico.
export const CODIGOS_PERIODICIDADE = [
  'PERIODICO_PADRAO',
  'PERIODICO_EXPOSTO',
] as const;
export type CodigoPeriodicidade = (typeof CODIGOS_PERIODICIDADE)[number];

export type LinhaPeriodicidade = {
  codigo: CodigoPeriodicidade;
  mesesValidade: number;
};

export type OverridePeriodicidade = {
  codigo: CodigoPeriodicidade;
  vigenteDesde: string; // AAAA-MM-DD
};

export function periodicidadeAplicavel(
  linhas: LinhaPeriodicidade[],
  overrides: OverridePeriodicidade[],
  dataBase: string, // AAAA-MM-DD
): LinhaPeriodicidade | null {
  const vigentes = overrides.filter((o) => o.vigenteDesde <= dataBase);
  let codigo: CodigoPeriodicidade = 'PERIODICO_PADRAO';
  if (vigentes.length > 0) {
    vigentes.sort((a, b) => {
      if (a.vigenteDesde !== b.vigenteDesde) {
        return a.vigenteDesde < b.vigenteDesde ? 1 : -1; // mais recente primeiro
      }
      return a.codigo < b.codigo ? -1 : 1; // empate: codigo ascendente
    });
    codigo = vigentes[0].codigo;
  }
  return linhas.find((l) => l.codigo === codigo) ?? null;
}
