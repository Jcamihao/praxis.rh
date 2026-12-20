import type {
  HttpErrorResponse,
  HttpInterceptorFn,
} from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, throwError } from 'rxjs';
import {
  CODIGO_ASSINATURA_ATRASADA,
  CODIGO_ASSINATURA_CANCELADA,
  type DadosSuspensao,
  urlPagamentoSegura,
} from '../../funcionalidades/auth/dominio/assinatura';
import { NavegacaoUnica } from './navegacao-unica';
import { codigoDo402 } from './rota-autenticada';

export const ROTA_ASSINATURA_SUSPENSA = '/assinatura-suspensa';

/**
 * Conta atrasada ou cancelada: a sessão segue e a tela de suspensão recebe o código e o link de pagamento
 * pelo estado da navegação, não pela URL. Somente leitura não redireciona: a tela de edição mostra o erro
 * e mantém o que foi digitado.
 */
export const interceptorAssinatura: HttpInterceptorFn = (req, next) => {
  const navegacao = inject(NavegacaoUnica);

  return next(req).pipe(
    catchError((erro: unknown) => {
      const dados = dadosDaSuspensao(req.url, erro);
      if (dados) navegacao.ir(ROTA_ASSINATURA_SUSPENSA, { state: dados });
      return throwError(() => erro);
    }),
  );
};

function dadosDaSuspensao(url: string, erro: unknown): DadosSuspensao | null {
  const codigo = codigoDo402(url, erro);
  if (
    codigo !== CODIGO_ASSINATURA_ATRASADA &&
    codigo !== CODIGO_ASSINATURA_CANCELADA
  ) {
    return null;
  }
  const corpo = (erro as HttpErrorResponse).error as {
    urlPagamento?: unknown;
  } | null;
  return { codigo, urlPagamento: urlPagamentoSegura(corpo?.urlPagamento) };
}
