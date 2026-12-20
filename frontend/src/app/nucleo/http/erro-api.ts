import { HttpErrorResponse } from '@angular/common/http';
import {
  CODIGO_SOMENTE_LEITURA,
  MENSAGEM_SOMENTE_LEITURA,
} from '../../funcionalidades/auth/dominio/assinatura';

/** Erro de API já normalizado para a tela tratar (plano, Task 4). */
export type ErroApi = {
  status: number;
  mensagem: string;
  retryAfterSegundos?: number;
  /** Código de negócio do corpo, quando o servidor manda um (ex.: TESTE_ENCERRADO). */
  codigo?: string;
};

/** Mensagens genéricas por estado quando o corpo não traz mensagem útil. */
const MENSAGEM_PADRAO: Record<number, string> = {
  0: 'Sem conexão com o servidor. Confira a internet e tente de novo.',
  401: 'Sua sessão expirou. Entre de novo.',
  403: 'Você não tem acesso a isso. Fale com o administrador.',
  404: 'Não encontramos isso. Volte e tente de novo.',
};

/** Normaliza qualquer falha HTTP em ErroApi (inclui Retry-After do 429). */
export function paraErroApi(erro: unknown): ErroApi {
  if (!(erro instanceof HttpErrorResponse)) {
    return {
      status: 0,
      mensagem:
        'Sem conexão com o servidor. Confira a internet e tente de novo.',
    };
  }
  const corpo = erro.error as {
    message?: string | string[];
    codigo?: unknown;
  } | null;
  const codigo = typeof corpo?.codigo === 'string' ? corpo.codigo : undefined;
  const doCorpo = Array.isArray(corpo?.message)
    ? corpo.message[0]
    : corpo?.message;
  const mensagem =
    codigo === CODIGO_SOMENTE_LEITURA
      ? MENSAGEM_SOMENTE_LEITURA
      : doCorpo?.trim() ||
        MENSAGEM_PADRAO[erro.status] ||
        'Não deu para concluir. Tente de novo.';
  const retryAfter = Number(erro.headers.get('Retry-After'));
  return {
    status: erro.status,
    mensagem,
    ...(Number.isFinite(retryAfter) && retryAfter > 0
      ? { retryAfterSegundos: retryAfter }
      : {}),
    ...(codigo ? { codigo } : {}),
  };
}
