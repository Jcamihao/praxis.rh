import type { HttpInterceptorFn } from '@angular/common/http';
import { ehRotaPublica } from './rota-publica';

const METODOS_DE_ESCRITA = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/** Cookies de sessão em toda requisição e x-csrf-token nas escritas. */
export const interceptorCsrf: HttpInterceptorFn = (req, next) => {
  if (ehRotaPublica(req.url)) return next(req);
  const comCookies = req.clone({ withCredentials: true });
  if (!METODOS_DE_ESCRITA.has(req.method)) return next(comCookies);
  const token = valorDoCookie('praxis_rh_csrf');
  return next(
    token
      ? comCookies.clone({ setHeaders: { 'x-csrf-token': token } })
      : comCookies,
  );
};

function valorDoCookie(nome: string): string | null {
  const par = document.cookie
    .split('; ')
    .find((entrada) => entrada.startsWith(`${nome}=`));
  return par ? decodeURIComponent(par.slice(nome.length + 1)) : null;
}
