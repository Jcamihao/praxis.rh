/** Resultado de leitura de formulário: ok com valor, ou falha com a frase para a pessoa. */
export type Resultado<T> = { ok: true; valor: T } | { ok: false; erro: string };

export function ok<T>(valor: T): Resultado<T> {
  return { ok: true, valor };
}

export function falha(erro: string): { ok: false; erro: string } {
  return { ok: false, erro };
}

/** Inteiro digitado (só dígitos); qualquer outra coisa vira null. */
export function inteiroDoTexto(texto: string): number | null {
  const limpo = texto.trim();
  return /^\d+$/.test(limpo) ? Number(limpo) : null;
}

/** "50", "12,5" ou "50%" viram basis points (5000, 1250). Vazio, negativo ou acima de `maximo` vira null. */
export function bpsDoPercentual(texto: string, maximo = 20_000): number | null {
  const limpo = texto.trim().replace('%', '').replace(',', '.');
  if (!/^\d+(\.\d{1,2})?$/.test(limpo)) return null;
  const bps = Math.round(Number(limpo) * 100);
  return bps <= maximo ? bps : null;
}

/** 5000 vira "50"; 1250 vira "12,5". */
export function percentualDoBps(bps: number): string {
  return String(bps / 100).replace('.', ',');
}

/** 26400 centavos vira "264,00" (texto para campo de valor, sem R$). */
export function textoDeCentavos(centavos: number): string {
  return (centavos / 100).toFixed(2).replace('.', ',');
}
