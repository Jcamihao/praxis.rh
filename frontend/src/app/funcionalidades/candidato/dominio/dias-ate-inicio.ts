export function textoDiasAteInicio(dias: number): string {
  if (dias === 0) return 'Início hoje.';
  if (dias === 1) return 'Início amanhã.';
  if (dias === -1) return 'Início foi ontem.';
  if (dias > 1) return `Início em ${dias} dias.`;
  return `Início foi há ${-dias} dias.`;
}
