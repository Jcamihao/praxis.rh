/** Um tipo de documento exigido pela empresa (CONTRATO-R1 §3.2). */
export type ItemModelo = {
  tipo: string;
  obrigatorio: boolean;
};

export const LIMITE_ITENS_MODELO = 20;

const PADRAO_TIPO = /^[A-Z0-9_]{1,40}$/;

/** Regra de tela: o servidor também confere e responde 422 (CONTRATO-R1 §5.5). */
export function validarModelo(itens: ItemModelo[]): string | null {
  if (itens.length === 0) return 'O modelo precisa de pelo menos um documento.';
  if (itens.length > LIMITE_ITENS_MODELO) {
    return `O modelo aceita no máximo ${LIMITE_ITENS_MODELO} itens.`;
  }
  const vistos = new Set<string>();
  for (const { tipo } of itens) {
    if (vistos.has(tipo)) return `O tipo ${tipo} aparece mais de uma vez.`;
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
    return `O tipo ${tipo} já está na lista.`;
  if (itens.length >= LIMITE_ITENS_MODELO) {
    return `O modelo aceita no máximo ${LIMITE_ITENS_MODELO} itens.`;
  }
  return null;
}
