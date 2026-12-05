import { formatarDataIso } from './data-iso';

/** Máscara dd/mm/aaaa enquanto digita. */
export function mascararData(valor: string): string {
  const d = valor.replace(/\D/g, '').slice(0, 8);
  if (d.length > 4) return `${d.slice(0, 2)}/${d.slice(2, 4)}/${d.slice(4)}`;
  if (d.length > 2) return `${d.slice(0, 2)}/${d.slice(2)}`;
  return d;
}

export function isoParaBr(iso: string): string {
  return iso ? formatarDataIso(iso).replace('—', '') : '';
}

/** dd/mm/aaaa para AAAA-MM-DD; null se o dia não existe. */
export function brParaIso(br: string): string | null {
  const casa = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(br);
  if (!casa) return null;
  const [, d, m, a] = casa;
  const data = new Date(Date.UTC(+a, +m - 1, +d));
  const existe =
    data.getUTCFullYear() === +a &&
    data.getUTCMonth() === +m - 1 &&
    data.getUTCDate() === +d;
  return existe ? `${a}-${m}-${d}` : null;
}
