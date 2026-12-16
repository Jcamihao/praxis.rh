// Dia de hoje (AAAA-MM-DD) no fuso do escritorio. O instante entra por parametro para teste.
const FUSO_ESCRITORIO = 'America/Sao_Paulo';

export const MS_POR_DIA = 24 * 60 * 60 * 1000;

// Dia AAAA-MM-DD como numero de dias desde a epoca. Compara dias de calendario, nunca instantes.
export function numeroDoDia(data: string): number {
  const [ano, mes, dia] = data.split('-').map(Number);
  return Date.UTC(ano, mes - 1, dia) / MS_POR_DIA;
}

// Soma dias de calendario a uma data civil AAAA-MM-DD (passado ou futuro), devolvendo data
// civil. Usado pelos prazos do DP (offset do evento) sem nunca mexer em instante nem fuso.
export function somarDias(dataIso: string, dias: number): string {
  return new Date((numeroDoDia(dataIso) + dias) * MS_POR_DIA)
    .toISOString()
    .slice(0, 10);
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

// Converte uma data civil de São Paulo para o instante correspondente à meia-noite.
function meiaNoiteSaoPaulo(data: Date): Date {
  const ano = data.getUTCFullYear();
  const mes = data.getUTCMonth();
  const dia = data.getUTCDate();
  const meioDia = new Date(Date.UTC(ano, mes, dia, 12));
  const deslocamento = new Intl.DateTimeFormat('en-US', {
    timeZone: FUSO_ESCRITORIO,
    timeZoneName: 'shortOffset',
  })
    .formatToParts(meioDia)
    .find((parte) => parte.type === 'timeZoneName')?.value;
  const partes = /^GMT([+-])(\d{1,2})(?::(\d{2}))?$/.exec(deslocamento ?? '');
  if (!partes) throw new Error('fuso horario indisponivel');
  const minutos =
    (Number(partes[2]) * 60 + Number(partes[3] ?? 0)) *
    (partes[1] === '-' ? -1 : 1);
  return new Date(Date.UTC(ano, mes, dia) - minutos * 60000);
}

// Instante da meia-noite de um dia civil AAAA-MM-DD no fuso do escritorio.
export function inicioDoDiaEmSaoPaulo(dia: string): Date {
  return meiaNoiteSaoPaulo(new Date(`${dia}T00:00:00Z`));
}

export function mesEmSaoPaulo(agora: Date): { inicio: Date; fim: Date } {
  const [ano, mes] = hojeEmSaoPaulo(agora).split('-').map(Number);
  return {
    inicio: meiaNoiteSaoPaulo(new Date(Date.UTC(ano, mes - 1, 1))),
    fim: meiaNoiteSaoPaulo(new Date(Date.UTC(ano, mes, 1))),
  };
}

// Semana civil de segunda a domingo, no fuso do escritorio.
export function semanaEmSaoPaulo(agora: Date): { inicio: Date; fim: Date } {
  const dia = new Date(numeroDoDia(hojeEmSaoPaulo(agora)) * MS_POR_DIA);
  const segunda = dia.getTime() - ((dia.getUTCDay() + 6) % 7) * MS_POR_DIA;
  return {
    inicio: meiaNoiteSaoPaulo(new Date(segunda)),
    fim: meiaNoiteSaoPaulo(new Date(segunda + 7 * MS_POR_DIA)),
  };
}
