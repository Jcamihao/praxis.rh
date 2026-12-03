// Dia de hoje (AAAA-MM-DD) no fuso do escritorio. O instante entra por parametro para teste.
const FUSO_ESCRITORIO = 'America/Sao_Paulo';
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
