import type { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, throwError } from 'rxjs';
import { SessaoStore } from '../../funcionalidades/auth/aplicacao/sessao.store';
import { CODIGO_TESTE_ENCERRADO } from '../../funcionalidades/auth/dominio/teste';
import { NavegacaoUnica } from './navegacao-unica';
import { codigoDo402 } from './rota-autenticada';

export const ROTA_TESTE_ENCERRADO = '/teste-encerrado';

/**
 * 402 TESTE_ENCERRADO numa chamada autenticada limpa a sessão e leva à tela de teste encerrado.
 * Quem já está nessa tela não é redirecionado de novo; outros 402 seguem para quem chamou.
 */
export const interceptorTesteEncerrado: HttpInterceptorFn = (req, next) => {
  const navegacao = inject(NavegacaoUnica);
  const sessao = inject(SessaoStore);

  return next(req).pipe(
    catchError((erro: unknown) => {
      if (codigoDo402(req.url, erro) === CODIGO_TESTE_ENCERRADO) {
        sessao.limpar();
        navegacao.ir(ROTA_TESTE_ENCERRADO);
      }
      return throwError(() => erro);
    }),
  );
};
