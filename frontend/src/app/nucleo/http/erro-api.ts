import { HttpErrorResponse } from '@angular/common/http';

/** Erro de API já normalizado para a tela tratar (plano, Task 4). */
export type ErroApi = {
  status: number;
  mensagem: string;
  retryAfterSegundos?: number;
};

/** Mensagens genéricas por estado quando o corpo não traz mensagem útil. */
const MENSAGEM_PADRAO: Record<number, string> = {
  0: 'Sem conexão com o servidor.',
  401: 'Sua sessão expirou. Entre de novo.',
  403: 'Você não tem acesso a isso.',
  404: 'Não encontramos o que você procurava.',
};

/** Normaliza qualquer falha HTTP em ErroApi (inclui Retry-After do 429). */
export function paraErroApi(erro: unknown): ErroApi {
  if (!(erro instanceof HttpErrorResponse)) {
    return { status: 0, mensagem: 'Sem conexão com o servidor.' };
  }
  const corpo = erro.error as { message?: string | string[] } | null;
  const doCorpo = Array.isArray(corpo?.message)
    ? corpo.message[0]
    : corpo?.message;
  const mensagem =
    doCorpo?.trim() ||
    MENSAGEM_PADRAO[erro.status] ||
    'Não foi possível concluir.';
  const retryAfter = Number(erro.headers.get('Retry-After'));
  return {
    status: erro.status,
    mensagem,
    ...(Number.isFinite(retryAfter) && retryAfter > 0
      ? { retryAfterSegundos: retryAfter }
      : {}),
  };
}
