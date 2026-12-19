// Prazo da folha (CLT art. 459 §1º): a competencia do mes anterior fica atrasada depois do 5º dia util
// do mes seguinte. Funcoes puras, sem Prisma: dias civis AAAA-MM-DD, nunca instante.
export const DIA_UTIL_PRAZO_FOLHA = 5;

export type EstadoFolha =
  'ABERTA' | 'CONSOLIDADA' | 'CALCULADA' | 'FECHADA' | 'SEM_COMPETENCIA';

export type AnoMes = { ano: number; mes: number };

export function anoMesDe(hoje: string): AnoMes {
  const [ano, mes] = hoje.split('-').map(Number);
  return { ano, mes };
}

export function primeiroDiaDoMes({ ano, mes }: AnoMes): string {
  return `${ano}-${String(mes).padStart(2, '0')}-01`;
}

export function competenciaAnterior(hoje: string): AnoMes {
  const { ano, mes } = anoMesDe(hoje);
  return mes === 1 ? { ano: ano - 1, mes: 12 } : { ano, mes: mes - 1 };
}

function ehFimDeSemana(data: Date): boolean {
  const diaDaSemana = data.getUTCDay();
  return diaDaSemana === 0 || diaDaSemana === 6;
}

// Quinto dia util do mes: pula sabado, domingo e os dias nao uteis do escritorio (AAAA-MM-DD).
export function quintoDiaUtil(
  { ano, mes }: AnoMes,
  diasNaoUteis: readonly string[],
): string {
  const naoUteis = new Set(diasNaoUteis);
  let uteis = 0;
  for (let dia = 1; ; dia++) {
    const data = new Date(Date.UTC(ano, mes - 1, dia));
    const civil = data.toISOString().slice(0, 10);
    if (ehFimDeSemana(data) || naoUteis.has(civil)) continue;
    uteis += 1;
    if (uteis === DIA_UTIL_PRAZO_FOLHA) return civil;
  }
}

// Atrasada = nao FECHADA e hoje passou do prazo (no dia do prazo ainda nao esta atrasada).
export function folhaAtrasada(
  estado: EstadoFolha,
  hoje: string,
  prazo: string,
): boolean {
  return estado !== 'FECHADA' && hoje > prazo;
}
