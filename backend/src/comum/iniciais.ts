// Iniciais para o avatar: primeira letra da primeira palavra e da ultima (no maximo duas), em maiuscula.
// Nome de uma palavra so = uma letra. Vazio = vazio. Nunca devolve o nome inteiro.
export function iniciais(nome: string): string {
  const palavras = nome
    .trim()
    .split(/\s+/)
    .filter((p) => p !== '');
  if (palavras.length === 0) return '';
  const primeira = Array.from(palavras[0])[0];
  if (palavras.length === 1) return primeira.toLocaleUpperCase('pt-BR');
  const ultima = Array.from(palavras[palavras.length - 1])[0];
  return (primeira + ultima).toLocaleUpperCase('pt-BR');
}
