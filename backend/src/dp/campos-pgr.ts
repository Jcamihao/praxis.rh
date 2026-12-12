import {
  aadDe,
  type CriptografiaService,
} from '../criptografia/criptografia.service';

export const TABELA_PGR = 'PgrResumo';

export const GRAUS_RISCO = ['GRAU_1', 'GRAU_2', 'GRAU_3', 'GRAU_4'] as const;
export type GrauRisco = (typeof GRAUS_RISCO)[number];

// AAD canonico por coluna: os agentes nocivos do PGR sao dado de saude (design fase 2, task 9).
export function aadDosAgentes(id: string, escritorioId: string): string {
  return aadDe(TABELA_PGR, 'agentes', id, escritorioId);
}

export function cifrarAgentes(
  cripto: CriptografiaService,
  escritorioId: string,
  id: string,
  texto: string,
): string {
  return cripto.cifrar(escritorioId, texto, aadDosAgentes(id, escritorioId));
}

export function decifrarAgentes(
  cripto: CriptografiaService,
  escritorioId: string,
  id: string,
  textoCifrado: string,
): string {
  return cripto.decifrar(
    escritorioId,
    textoCifrado,
    aadDosAgentes(id, escritorioId),
  );
}
