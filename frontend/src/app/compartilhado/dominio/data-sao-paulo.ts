/** Dia civil de hoje em São Paulo, como AAAA-MM-DD (fuso fixo do produto, não o do aparelho). */
export function hojeIsoSaoPaulo(agora: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(agora);
}
