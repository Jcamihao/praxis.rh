import type { HttpInterceptorFn } from '@angular/common/http';

export const PREFIXO_API = '/api';

function ehCaminhoAbsolutoDoSite(url: string): boolean {
  return url.startsWith('/') && !url.startsWith('//');
}

function jaTemPrefixo(url: string): boolean {
  return url.startsWith(`${PREFIXO_API}/`);
}

/** Leva toda chamada de caminho absoluto do site para /api, na mesma origem. */
export const interceptorApi: HttpInterceptorFn = (req, next) => {
  if (!ehCaminhoAbsolutoDoSite(req.url) || jaTemPrefixo(req.url)) {
    return next(req);
  }
  return next(req.clone({ url: `${PREFIXO_API}${req.url}` }));
};
