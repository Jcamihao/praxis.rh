import { somarDias } from '../../comum/datas';

// Dia util do prazo da CAT (design fase 2, task 8): seg-sex que nao e feriado. O dia da
// ocorrencia nunca e candidato (o prazo e o 1º dia util SEGUINTE); se o candidato cai em
// feriado, continua avancando. Calculo por numero de dia civil — sem relogio nem fuso.
export function proximoDiaUtil(
  em: string,
  feriados: readonly string[],
): string {
  const feriadosSet = new Set(feriados);
  let candidato = somarDias(em, 1);
  while (ehFimDeSemana(candidato) || feriadosSet.has(candidato)) {
    candidato = somarDias(candidato, 1);
  }
  return candidato;
}

export function ehFimDeSemana(dia: string): boolean {
  const diaSemana = new Date(`${dia}T00:00:00Z`).getUTCDay();
  return diaSemana === 0 || diaSemana === 6;
}
