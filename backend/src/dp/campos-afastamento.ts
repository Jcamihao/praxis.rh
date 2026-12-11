import {
  aadDe,
  type CriptografiaService,
} from '../criptografia/criptografia.service';

export const TABELA_AFASTAMENTO = 'Afastamento';

// AAD canonico por coluna (tabela|coluna|id|escritorioId): texto cifrado copiado para outra linha ou
// outro escritorio nao decifra. Especie e observacao sao dado de saude (spec DP, secao 6).
export function aadDaEspecie(id: string, escritorioId: string): string {
  return aadDe(TABELA_AFASTAMENTO, 'especie', id, escritorioId);
}

export function aadDaObservacao(id: string, escritorioId: string): string {
  return aadDe(TABELA_AFASTAMENTO, 'observacao', id, escritorioId);
}

export function cifrarEspecie(
  cripto: CriptografiaService,
  escritorioId: string,
  id: string,
  texto: string,
): string {
  return cripto.cifrar(escritorioId, texto, aadDaEspecie(id, escritorioId));
}

export function cifrarObservacao(
  cripto: CriptografiaService,
  escritorioId: string,
  id: string,
  texto: string,
): string {
  return cripto.cifrar(escritorioId, texto, aadDaObservacao(id, escritorioId));
}

export function decifrarEspecie(
  cripto: CriptografiaService,
  escritorioId: string,
  id: string,
  textoCifrado: string,
): string {
  return cripto.decifrar(
    escritorioId,
    textoCifrado,
    aadDaEspecie(id, escritorioId),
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
