const FORMATO_DATA_HORA = new Intl.DateTimeFormat('pt-BR', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'America/Sao_Paulo',
});

/** Data ISO (UTC da API) exibida no horário de Brasília. */
export function formatarDataHoraSp(iso: string): string {
  return FORMATO_DATA_HORA.format(new Date(iso));
}

/** AAAA-MM-DD vira DD/MM/AAAA sem passar por Date (sem deslocar o dia). */
export function formatarDataIso(dataIso: string): string {
  const [ano, mes, dia] = dataIso.split('-');
  return ano && mes && dia ? `${dia}/${mes}/${ano}` : dataIso;
}
