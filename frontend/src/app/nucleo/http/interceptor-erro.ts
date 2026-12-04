import type { HttpInterceptorFn } from '@angular/common/http';
import { catchError, throwError } from 'rxjs';
import { paraErroApi } from './erro-api';

/** Converte a falha HTTP em ErroApi antes de chegar a quem consome. */
export const interceptorErro: HttpInterceptorFn = (req, next) =>
  next(req).pipe(
    catchError((erro: unknown) => throwError(() => paraErroApi(erro))),
  );
