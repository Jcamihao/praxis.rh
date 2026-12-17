import { falha, inteiroDoTexto, ok, type Resultado } from './leitura-campos';

/** Teto mensal de HE em minutos: 744:00 é o máximo. */
export const TETO_HE_MAXIMO_MINUTOS = 44_640;
export const TETO_HE_INVALIDO = 'Teto inválido. Use de 0:00 a 744:00.';

export type PartesDuracao = { horas: string; minutos: string };

/** Vazio nas duas caixas vira null (sem teto). Minutos acima de 59 ou acima de 744:00 são inválidos. */
export function tetoDasPartes(partes: PartesDuracao): Resultado<number | null> {
  const horasTexto = partes.horas.trim();
  const minutosTexto = partes.minutos.trim();
  if (!horasTexto && !minutosTexto) return ok(null);
  const horas = horasTexto ? inteiroDoTexto(horasTexto) : 0;
  const minutos = minutosTexto ? inteiroDoTexto(minutosTexto) : 0;
  if (horas === null || minutos === null || minutos > 59) {
    return falha(TETO_HE_INVALIDO);
  }
  const total = horas * 60 + minutos;
  return total <= TETO_HE_MAXIMO_MINUTOS ? ok(total) : falha(TETO_HE_INVALIDO);
}

/** Minutos do mestre viram horas e minutos para as caixas; null vira vazio (sem teto). */
export function partesDoTeto(minutos: number | null): PartesDuracao {
  if (minutos === null) return { horas: '', minutos: '' };
  return {
    horas: String(Math.floor(minutos / 60)),
    minutos: String(minutos % 60).padStart(2, '0'),
  };
}
