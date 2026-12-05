/** Formata `AAAA-MM-DD` como `DD/MM/AAAA` sem passar pelo Date (sem fuso). */
export function formatarDataIso(iso: string | null | undefined): string {
  const casa = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso ?? '');
  return casa ? `${casa[3]}/${casa[2]}/${casa[1]}` : '—';
}

/** Período no formato do design: "05/01 – 16/01", "12/12" (um dia) ou com ano se cruzar de ano. */
export function formatarPeriodoIso(inicio: string, fim: string): string {
  const completo = (iso: string) => formatarDataIso(iso);
  if (inicio.slice(0, 4) !== fim.slice(0, 4)) {
    return `${completo(inicio)} – ${completo(fim)}`;
  }
  const curto = (iso: string) => completo(iso).slice(0, 5);
  return inicio === fim ? curto(inicio) : `${curto(inicio)} – ${curto(fim)}`;
}
