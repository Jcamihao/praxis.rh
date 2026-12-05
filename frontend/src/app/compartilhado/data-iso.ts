/** Formata `AAAA-MM-DD` como `DD/MM/AAAA` sem passar pelo Date (sem fuso). */
export function formatarDataIso(iso: string | null | undefined): string {
  const casa = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso ?? '');
  return casa ? `${casa[3]}/${casa[2]}/${casa[1]}` : '—';
}
