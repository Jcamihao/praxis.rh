import { BadRequestException } from '@nestjs/common';

// HH:MM de 00:00 a 23:59. Minutos desde 00:00 e o unico formato interno (inteiro, sem float).
const HORA_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;

export function horaParaMinutos(hora: string): number {
  const achado = HORA_RE.exec(hora);
  if (!achado) throw new BadRequestException('hora invalida');
  return Number(achado[1]) * 60 + Number(achado[2]);
}

export function minutosParaHora(minutos: number): string {
  const h = Math.floor(minutos / 60);
  const m = minutos % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

const FORMATO_HORA = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'America/Sao_Paulo',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

// Minuto do dia no relogio de Sao Paulo (usado so para o dia em aberto de hoje).
export function minutoDoDiaEmSaoPaulo(agora: Date): number {
  const partes = FORMATO_HORA.formatToParts(agora);
  const h = Number(partes.find((p) => p.type === 'hour')?.value);
  const m = Number(partes.find((p) => p.type === 'minute')?.value);
  return h * 60 + m;
}
