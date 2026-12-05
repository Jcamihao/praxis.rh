import type { ErroApi } from '../nucleo/http/erro-api';

/** Texto da falha para a tela: 429 com segundos, 403 de módulo e o padrão da tela. */
export function mensagemDeErro(falha: unknown, padrao: string): string {
  const erro = falha as Partial<ErroApi> | null;
  if (erro?.status === 429) {
    const espera = erro.retryAfterSegundos;
    return espera
      ? `Muitas tentativas. Tente de novo em ${espera} segundos.`
      : 'Muitas tentativas. Tente mais tarde.';
  }
  if (erro?.status === 403) return 'Você não tem acesso a este módulo.';
  return padrao;
}
