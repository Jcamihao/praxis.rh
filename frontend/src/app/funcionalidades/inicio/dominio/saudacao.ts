const FUSO = 'America/Sao_Paulo';

/** Saudação pela hora em São Paulo, não pelo fuso do navegador. */
export function saudacao(agora: Date): string {
  const hora = Number(
    new Intl.DateTimeFormat('pt-BR', {
      hour: '2-digit',
      hourCycle: 'h23',
      timeZone: FUSO,
    })
      .formatToParts(agora)
      .find((parte) => parte.type === 'hour')?.value,
  );
  if (hora >= 5 && hora < 12) return 'Bom dia';
  if (hora >= 12 && hora < 18) return 'Boa tarde';
  return 'Boa noite';
}

/** Data por extenso em São Paulo, no formato do design: "Quinta, 3 de dezembro.". */
export function dataPorExtenso(agora: Date): string {
  const partes = new Intl.DateTimeFormat('pt-BR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: FUSO,
  }).formatToParts(agora);
  const valor = (tipo: string) =>
    partes.find((parte) => parte.type === tipo)?.value ?? '';
  const diaDaSemana = valor('weekday').replace('-feira', '');
  const dia = diaDaSemana.charAt(0).toUpperCase() + diaDaSemana.slice(1);
  return `${dia}, ${valor('day')} de ${valor('month')}.`;
}
