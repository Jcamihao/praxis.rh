const MS_POR_DIA = 24 * 60 * 60 * 1000;

// Regra pura: sem teste (null) nunca encerra. Encerra exatamente em testeAte (limite incluido).
export function testeEncerrado(testeAte: Date | null, agora: Date): boolean {
  return testeAte !== null && testeAte.getTime() <= agora.getTime();
}

// Abertura + N dias em milissegundos exatos (sem fuso, sem calendario).
export function calcularTesteAte(abertura: Date, dias: number): Date {
  return new Date(abertura.getTime() + dias * MS_POR_DIA);
}
