export function formatarReais(centavos: number): string {
  const sinal = centavos < 0 ? '-' : '';
  const absoluto = Math.abs(centavos);
  const reais = Math.floor(absoluto / 100);
  const centavosRestantes = String(absoluto % 100).padStart(2, '0');
  return `${sinal}R$ ${agruparMilhares(reais)},${centavosRestantes}`;
}

function agruparMilhares(inteiro: number): string {
  return String(inteiro).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}
