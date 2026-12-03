import { normalizarParaBusca } from '../comum/normalizar-busca';

// Linhas lidas por busca. Acima disso a busca e limitada e a tela pede para refinar.
export const TETO_BUSCA = 500;

// Termo vazio acha tudo. Procura no nome do candidato e no nome da empresa.
export function combinaTermo(
  termo: string,
  pessoaNome: string,
  empresaNome: string,
): boolean {
  const alvo = normalizarParaBusca(termo);
  if (alvo === '') return true;
  return (
    normalizarParaBusca(pessoaNome).includes(alvo) ||
    normalizarParaBusca(empresaNome).includes(alvo)
  );
}
