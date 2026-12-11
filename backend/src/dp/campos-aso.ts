import {
  aadDe,
  type CriptografiaService,
} from '../criptografia/criptografia.service';

export const TABELA_ASO = 'Aso';

// Tipos do ASO (design fase 2, task 3). Moram aqui (e nao no motor) para regras/validade.ts
// importar o tipo sem ciclo: o motor so conhece dados, nunca cifracao.
export const TIPOS_ASO = [
  'ADMISSIONAL',
  'PERIODICO',
  'RETORNO',
  'MUDANCA_RISCO',
  'DEMISSIONAL',
] as const;
export type TipoAso = (typeof TIPOS_ASO)[number];

export const RESULTADOS_ASO = ['APTO', 'INAPTO'] as const;
export type ResultadoAso = (typeof RESULTADOS_ASO)[number];

// AAD canonico por coluna (tabela|coluna|id|escritorioId): resultado, emissor e observacao do
// ASO sao dado de saude (design fase 2, secao de cifracao) e nunca vao para o log.
export function aadDaResultado(id: string, escritorioId: string): string {
  return aadDe(TABELA_ASO, 'resultado', id, escritorioId);
}

export function aadDoEmissor(id: string, escritorioId: string): string {
  return aadDe(TABELA_ASO, 'emissor', id, escritorioId);
}

export function aadDaObservacao(id: string, escritorioId: string): string {
  return aadDe(TABELA_ASO, 'observacao', id, escritorioId);
}

export function cifrarResultado(
  cripto: CriptografiaService,
  escritorioId: string,
  id: string,
  texto: string,
): string {
  return cripto.cifrar(escritorioId, texto, aadDaResultado(id, escritorioId));
}

export function cifrarEmissor(
  cripto: CriptografiaService,
  escritorioId: string,
  id: string,
  texto: string,
): string {
  return cripto.cifrar(escritorioId, texto, aadDoEmissor(id, escritorioId));
}

export function cifrarObservacao(
  cripto: CriptografiaService,
  escritorioId: string,
  id: string,
  texto: string,
): string {
  return cripto.cifrar(escritorioId, texto, aadDaObservacao(id, escritorioId));
}

export function decifrarResultado(
  cripto: CriptografiaService,
  escritorioId: string,
  id: string,
  textoCifrado: string,
): string {
  return cripto.decifrar(
    escritorioId,
    textoCifrado,
    aadDaResultado(id, escritorioId),
  );
}

export function decifrarEmissor(
  cripto: CriptografiaService,
  escritorioId: string,
  id: string,
  textoCifrado: string,
): string {
  return cripto.decifrar(
    escritorioId,
    textoCifrado,
    aadDoEmissor(id, escritorioId),
  );
}

export function decifrarObservacao(
  cripto: CriptografiaService,
  escritorioId: string,
  id: string,
  textoCifrado: string,
): string {
  return cripto.decifrar(
    escritorioId,
    textoCifrado,
    aadDaObservacao(id, escritorioId),
  );
}
