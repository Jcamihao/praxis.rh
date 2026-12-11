import { formatarDataIso } from '../../../../compartilhado/data-iso';

export function periodoCurto(inicio: string, fim: string): string {
  const curto = (dia: string) => formatarDataIso(dia).slice(0, 5);
  return inicio === fim ? curto(inicio) : `${curto(inicio)} – ${curto(fim)}`;
}
