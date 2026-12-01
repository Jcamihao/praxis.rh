// Dia de hoje (AAAA-MM-DD) no fuso do escritorio. O instante entra por parametro para teste.
const FUSO_ESCRITORIO = 'America/Sao_Paulo';
const FORMATO_DIA = new Intl.DateTimeFormat('en-CA', {
  timeZone: FUSO_ESCRITORIO,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

export function hojeEmSaoPaulo(agora: Date = new Date()): string {
  return FORMATO_DIA.format(agora);
}
