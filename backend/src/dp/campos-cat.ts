import {
  aadDe,
  type CriptografiaService,
} from '../criptografia/criptografia.service';

export const TABELA_CAT = 'Cat';

export const TIPOS_CAT = ['TRABALHO', 'TRAJE', 'DOENCA_OCUPACIONAL'] as const;
export type TipoCat = (typeof TIPOS_CAT)[number];

// AAD canonico por coluna: a natureza da CAT e dado de saude (design fase 2, task 8).
export function aadDaNatureza(id: string, escritorioId: string): string {
  return aadDe(TABELA_CAT, 'natureza', id, escritorioId);
}

export function cifrarNatureza(
  cripto: CriptografiaService,
  escritorioId: string,
  id: string,
  texto: string,
): string {
  return cripto.cifrar(escritorioId, texto, aadDaNatureza(id, escritorioId));
}

export function decifrarNatureza(
  cripto: CriptografiaService,
  escritorioId: string,
  id: string,
  textoCifrado: string,
): string {
  return cripto.decifrar(
    escritorioId,
    textoCifrado,
    aadDaNatureza(id, escritorioId),
  );
}
