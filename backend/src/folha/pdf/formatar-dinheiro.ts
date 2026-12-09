export function formatarReais(centavos: number): string {
  if (!Number.isSafeInteger(centavos))
    throw new Error('valor monetario invalido');
  const sinal = centavos < 0 ? '-' : '';
  const absoluto = Math.abs(centavos);
  const centavosRestantes = absoluto % 100;
  const reais = (absoluto - centavosRestantes) / 100;
  return `${sinal}R$ ${agruparMilhares(reais)},${String(centavosRestantes).padStart(2, '0')}`;
}

function agruparMilhares(inteiro: number): string {
  return String(inteiro).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}
