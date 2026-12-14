export const LIMITE_ANEXO_ASO_BYTES = 5 * 1024 * 1024;
export const TIPOS_ANEXO_ASO = [
  'application/pdf',
  'image/jpeg',
  'image/png',
] as const;

export const MENSAGENS_ANEXO_ASO = {
  escolhaArquivo: 'Escolha um arquivo.',
  vazio: 'Arquivo vazio.',
  grande: 'Arquivo acima de 5 MB.',
  tipo: 'Tipo de arquivo não aceito.',
} as const;

export type ArquivoParaAnexo = { tamanho: number; tipo: string };

/** Confere o arquivo antes de enviar (o servidor repete a conferência): texto do erro, ou null se serve. */
export function validarAnexoAso(arquivo: ArquivoParaAnexo): string | null {
  if (arquivo.tamanho === 0) return MENSAGENS_ANEXO_ASO.vazio;
  if (arquivo.tamanho > LIMITE_ANEXO_ASO_BYTES) {
    return MENSAGENS_ANEXO_ASO.grande;
  }
  if (!TIPOS_ANEXO_ASO.includes(arquivo.tipo as never)) {
    return MENSAGENS_ANEXO_ASO.tipo;
  }
  return null;
}

/** Extensão do arquivo baixado a partir do tipo que o servidor devolve. */
export function extensaoDoAnexo(tipo: string): string {
  if (tipo === 'application/pdf') return 'pdf';
  if (tipo === 'image/jpeg') return 'jpg';
  if (tipo === 'image/png') return 'png';
  return 'bin';
}
