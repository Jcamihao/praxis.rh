import { aadDe } from '../criptografia/criptografia.service';

export const TABELA_LEMBRETE = 'Lembrete';

// Unica coluna cifrada do lembrete: o titulo pode citar nome de pessoa.
// AAD canonico: tabela|coluna|id|escritorioId. Valor copiado para outro lembrete nao decifra.
export function aadDoLembrete(id: string, escritorioId: string): string {
  return aadDe(TABELA_LEMBRETE, 'titulo', id, escritorioId);
}
