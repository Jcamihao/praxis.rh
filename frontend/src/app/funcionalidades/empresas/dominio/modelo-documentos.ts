/** Um tipo de documento exigido pela empresa (CONTRATO-R1 §3.2). */
export type ItemModelo = {
  tipo: string;
  obrigatorio: boolean;
};

export const LIMITE_ITENS_MODELO = 20;

const PADRAO_TIPO = /^[A-Z0-9_]{1,40}$/;

/** Regra de tela: o servidor também confere e responde 422 (CONTRATO-R1 §5.5). */
export function validarModelo(itens: ItemModelo[]): string | null {
  if (itens.length === 0) return 'Adicione pelo menos um documento ao modelo.';
  if (itens.length > LIMITE_ITENS_MODELO) {
    return `Use no máximo ${LIMITE_ITENS_MODELO} itens no modelo.`;
  }
  const vistos = new Set<string>();
  for (const { tipo } of itens) {
    if (vistos.has(tipo)) return `Há um tipo repetido. Deixe só um de cada.`;
    vistos.add(tipo);
  }
  return null;
}

/** Confere um tipo antes de entrar na lista da tela (o servidor confere de novo). */
export function validarNovoItem(
  itens: ItemModelo[],
  tipo: string,
): string | null {
  if (!tipo) return 'Informe o tipo do documento.';
  if (!PADRAO_TIPO.test(tipo))
    return 'Use só letras maiúsculas, números e _ (até 40).';
  if (itens.some((item) => item.tipo === tipo))
    return `Esse tipo já está na lista. Escolha outro.`;
  if (itens.length >= LIMITE_ITENS_MODELO) {
    return `Use no máximo ${LIMITE_ITENS_MODELO} itens no modelo.`;
  }
  return null;
}

/** Erro por item (linha do design), ou null para o item. Vazio e repetido, conferidos sem diferenciar maiúsculas. */
export function validarItens(itens: ItemModelo[]): (string | null)[] {
  const vistos = new Set<string>();
  return itens.map(({ tipo }) => {
    if (!tipo.trim()) return 'Informe o tipo do documento.';
    const chave = tipo.trim().toLowerCase();
    if (vistos.has(chave)) return 'Esse tipo já está na lista. Escolha outro.';
    vistos.add(chave);
    return null;
  });
}

/** Texto livre da tela (rótulo) vira código do contrato: sem acento, maiúsculo, espaços viram _. */
export function codificarTipo(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40);
}
