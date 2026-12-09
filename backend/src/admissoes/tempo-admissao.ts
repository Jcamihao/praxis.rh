import { MS_POR_DIA } from '../comum/datas';

// Tempo da admissao e links sem abertura (docs/CONTRATO-INDICADORES-TEMPO.md). Funcoes puras, sem banco.
export const JANELA_TEMPO_DIAS = 30;
export const DIAS_SEM_ABRIR_LINK = 3;
export const LIMITE_AMOSTRA_TEMPO = 2000;

export type ParDeDatas = { criadoEm: Date; completaEm: Date };

// Admissoes completas a partir deste instante (ate agora) entram na mediana.
export function corteJanelaTempo(agora: Date): Date {
  return new Date(agora.getTime() - JANELA_TEMPO_DIAS * MS_POR_DIA);
}

// Admissao e link criados antes deste instante ja passaram de DIAS_SEM_ABRIR_LINK dias.
export function corteSemAbrirLink(agora: Date): Date {
  return new Date(agora.getTime() - DIAS_SEM_ABRIR_LINK * MS_POR_DIA);
}

// Admissoes sem completaEm (anteriores a migration) ficam de fora da mediana.
export function paresCompletos(
  linhas: { criadoEm: Date; completaEm: Date | null }[],
): ParDeDatas[] {
  return linhas.flatMap((linha) =>
    linha.completaEm === null
      ? []
      : [{ criadoEm: linha.criadoEm, completaEm: linha.completaEm }],
  );
}

// Mediana, em dias com 1 casa decimal, de completaEm - criadoEm. Vazia: null.
export function medianaDeDias(pares: ParDeDatas[]): number | null {
  if (pares.length === 0) return null;
  const dias = pares.map(diasEntre).sort((a, b) => a - b);
  const meio = Math.floor(dias.length / 2);
  const mediana =
    dias.length % 2 === 1 ? dias[meio] : (dias[meio - 1] + dias[meio]) / 2;
  return Math.round(mediana * 10) / 10;
}

function diasEntre(par: ParDeDatas): number {
  return (par.completaEm.getTime() - par.criadoEm.getTime()) / MS_POR_DIA;
}
