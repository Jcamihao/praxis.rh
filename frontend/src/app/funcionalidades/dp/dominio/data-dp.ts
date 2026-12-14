import {
  brParaIso,
  isoParaBr,
  mascararData,
} from '../../../compartilhado/data-br';

const DATA_HORA_BR = /^(\d{2}\/\d{2}\/\d{4}) (\d{2}):(\d{2})$/;
const DATA_HORA_ISO = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})$/;
const MILISSEGUNDOS_POR_DIA = 86_400_000;

/** Máscara dd/mm/aaaa hh:mm enquanto digita; no máximo 12 dígitos. */
export function mascararDataHora(valor: string): string {
  const digitos = valor.replace(/\D/g, '').slice(0, 12);
  const data = mascararData(digitos.slice(0, 8));
  if (digitos.length <= 8) return data;
  const hora = digitos.slice(8);
  const horaMascarada =
    hora.length > 2 ? `${hora.slice(0, 2)}:${hora.slice(2)}` : hora;
  return `${data} ${horaMascarada}`;
}

/** dd/mm/aaaa hh:mm para AAAA-MM-DDTHH:mm; null se a data ou a hora não existem. */
export function brParaIsoDataHora(br: string): string | null {
  const casa = DATA_HORA_BR.exec(br);
  if (!casa) return null;
  const [, data = '', hora = '', minuto = ''] = casa;
  const iso = brParaIso(data);
  if (iso === null || Number(hora) > 23 || Number(minuto) > 59) return null;
  return `${iso}T${hora}:${minuto}`;
}

/** AAAA-MM-DDTHH:mm para dd/mm/aaaa hh:mm; vazio quando o valor não é ISO. */
export function isoParaBrDataHora(iso: string): string {
  const casa = DATA_HORA_ISO.exec(iso);
  if (!casa) return '';
  const [, data = '', hora = '', minuto = ''] = casa;
  return `${isoParaBr(data)} ${hora}:${minuto}`;
}

/** Hoje em AAAA-MM-DD, pelo relógio local. */
export function hojeIso(agora: Date = new Date()): string {
  const dois = (n: number): string => String(n).padStart(2, '0');
  return `${agora.getFullYear()}-${dois(agora.getMonth() + 1)}-${dois(agora.getDate())}`;
}

/** Dias corridos de `de` até `ate` (ambos AAAA-MM-DD), sem fuso. Negativo se `ate` é antes. */
export function diasEntre(de: string, ate: string): number {
  return Math.round(
    (instanteUtc(ate) - instanteUtc(de)) / MILISSEGUNDOS_POR_DIA,
  );
}

function instanteUtc(iso: string): number {
  const [ano = 0, mes = 1, dia = 1] = iso.split('-').map(Number);
  return Date.UTC(ano, mes - 1, dia);
}
