export const TAMANHO_MAXIMO_ARQUIVO = 5_242_880;

const TIPOS_ACEITOS: readonly string[] = [
  'application/pdf',
  'image/jpeg',
  'image/png',
];

/** Valor do atributo accept do campo de arquivo. */
export const ACEITOS_NO_SELETOR = TIPOS_ACEITOS.join(',');

export type ArquivoEnvio = { type: string; size: number };

export type ErroArquivo = 'VAZIO' | 'GRANDE' | 'FORMATO';

/** Ajuda de tela: a API confere o conteúdo de novo (CONTRATO-R1 7). */
export function validarArquivo(arquivo: ArquivoEnvio): ErroArquivo | null {
  if (arquivo.size === 0) return 'VAZIO';
  if (arquivo.type && !TIPOS_ACEITOS.includes(arquivo.type)) return 'FORMATO';
  if (arquivo.size > TAMANHO_MAXIMO_ARQUIVO) return 'GRANDE';
  return null;
}

const MENSAGENS: Record<ErroArquivo, string> = {
  VAZIO: 'Arquivo vazio. Escolha outro.',
  GRANDE: 'Arquivo maior que 5 MB. Envie um arquivo menor.',
  FORMATO: 'Formato não aceito. Envie PDF, JPG ou PNG.',
};

export function mensagemErroArquivo(erro: ErroArquivo): string {
  return MENSAGENS[erro];
}
