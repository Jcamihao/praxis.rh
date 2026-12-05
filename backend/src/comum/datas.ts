// Dia de hoje (AAAA-MM-DD) no fuso do escritorio. O instante entra por parametro para teste.
const FUSO_ESCRITORIO = 'America/Sao_Paulo';

export const MS_POR_DIA = 24 * 60 * 60 * 1000;

// Dia AAAA-MM-DD como numero de dias desde a epoca. Compara dias de calendario, nunca instantes.
export function numeroDoDia(data: string): number {
  const [ano, mes, dia] = data.split('-').map(Number);
  return Date.UTC(ano, mes - 1, dia) / MS_POR_DIA;
}
const FORMATO_DIA = new Intl.DateTimeFormat('en-CA', {
  timeZone: FUSO_ESCRITORIO,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

// Dia civil (AAAA-MM-DD) de uma coluna @db.Date: o Prisma devolve meia-noite UTC, entao o dia e o da data UTC.
export function diaCivil(data: Date): string {
  return data.toISOString().slice(0, 10);
}

export function hojeEmSaoPaulo(agora: Date = new Date()): string {
  return FORMATO_DIA.format(agora);
}
