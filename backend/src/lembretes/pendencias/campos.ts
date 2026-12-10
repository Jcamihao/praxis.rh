import { aadDe } from '../../criptografia/criptografia.service';

export const TABELA_PENDENCIA_REGRA = 'PendenciaRegra';

// Unico campo cifrado da pendencia: o titulo cita nome de pessoa. AAD canonico, como o do Lembrete.
export function aadDaPendencia(id: string, escritorioId: string): string {
  return aadDe(TABELA_PENDENCIA_REGRA, 'titulo', id, escritorioId);
}
