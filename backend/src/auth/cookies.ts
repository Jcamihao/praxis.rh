import { randomBytes } from 'node:crypto';
import type { Response } from 'express';
import { ACESSO_SEGUNDOS } from './jwt.config';

// Nomes fixos. O acesso e o refresh sao httpOnly (o script nao le); o CSRF e legivel por JS, para o
// front copiar no header x-csrf-token.
export const COOKIE_ACESSO = 'praxis_rh_acesso';
export const COOKIE_REFRESH = 'praxis_rh_refresh';
export const COOKIE_CSRF = 'praxis_rh_csrf';
export const HEADER_CSRF = 'x-csrf-token';

export const REFRESH_SEGUNDOS = 7 * 24 * 3600;
// Path do refresh: `Path` aceita um valor so, e /auth e o unico prefixo que cobre /auth/renovar e
// /auth/sair e sair de /auth. Fora dele o navegador nem envia o refresh (nunca `/`).
export const PATH_REFRESH = '/auth';

// Token de sessao e CSRF: 32 bytes aleatorios = 43 caracteres base64url.
export const FORMATO_TOKEN = /^[A-Za-z0-9_-]{43}$/;
export const novoToken = () => randomBytes(32).toString('base64url');

export type Tokens = { acesso: string; refresh: string; csrf: string };
type Res = Pick<Response, 'cookie' | 'clearCookie'>;

// Cookie por nome, sem dependencia. Repetido: vale o primeiro. Valor mal codificado = ausente.
export function lerCookie(
  cabecalho: string | undefined,
  nome: string,
): string | undefined {
  for (const parte of (cabecalho ?? '').split(';')) {
    const i = parte.indexOf('=');
    if (i < 0 || parte.slice(0, i).trim() !== nome) continue;
    try {
      return decodeURIComponent(parte.slice(i + 1).trim()) || undefined;
    } catch {
      return undefined;
    }
  }
  return undefined;
}

// Secure em producao. Le o ambiente na hora (sem cache).
const seguro = (env: NodeJS.ProcessEnv) => env.NODE_ENV === 'production';

export function definirCookies(
  res: Res,
  t: Tokens,
  env: NodeJS.ProcessEnv = process.env,
): void {
  const secure = seguro(env);
  res.cookie(COOKIE_ACESSO, t.acesso, {
    httpOnly: true,
    sameSite: 'strict',
    secure,
    path: '/',
    maxAge: ACESSO_SEGUNDOS * 1000,
  });
  res.cookie(COOKIE_REFRESH, t.refresh, {
    httpOnly: true,
    sameSite: 'strict',
    secure,
    path: PATH_REFRESH,
    maxAge: REFRESH_SEGUNDOS * 1000,
  });
  res.cookie(COOKIE_CSRF, t.csrf, {
    httpOnly: false,
    sameSite: 'strict',
    secure,
    path: '/',
    maxAge: REFRESH_SEGUNDOS * 1000,
  });
}

// Logout: apaga os tres com o mesmo Path e os mesmos atributos de quando foram criados.
export function limparCookies(
  res: Res,
  env: NodeJS.ProcessEnv = process.env,
): void {
  const secure = seguro(env);
  res.clearCookie(COOKIE_ACESSO, {
    httpOnly: true,
    sameSite: 'strict',
    secure,
    path: '/',
  });
  res.clearCookie(COOKIE_REFRESH, {
    httpOnly: true,
    sameSite: 'strict',
    secure,
    path: PATH_REFRESH,
  });
  res.clearCookie(COOKIE_CSRF, {
    httpOnly: false,
    sameSite: 'strict',
    secure,
    path: '/',
  });
}
