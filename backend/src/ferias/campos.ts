import { aadDe } from '../criptografia/criptografia.service';

export const TABELA_AUSENCIA = 'Ausencia';

// Unica coluna cifrada da ausencia: a observacao pode ter dado de saude. AAD canonico: tabela|coluna|id|escritorioId.
// Valor copiado para outra ausencia ou outro escritorio nao decifra.
export function aadDaObservacao(id: string, escritorioId: string): string {
  return aadDe(TABELA_AUSENCIA, 'observacao', id, escritorioId);
}

// Especie do afastamento (LICENCA): dado de saude, cifrado como a observacao. Mesmo AAD canonico por coluna.
export function aadDaEspecie(id: string, escritorioId: string): string {
  return aadDe(TABELA_AUSENCIA, 'especie', id, escritorioId);
}

// Motivo da recusa: texto do colaborador ou da equipe, pode ter dado de saude. Mesmo padrao de AAD.
export function aadDoMotivoRecusa(id: string, escritorioId: string): string {
  return aadDe(TABELA_AUSENCIA, 'motivoRecusa', id, escritorioId);
}
