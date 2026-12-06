import type { NextFunction, Request, Response } from 'express';

// Token do link so no cabecalho (nunca na URL, nunca no corpo).
export const CABECALHO_TOKEN = 'x-link-token';

// Toda resposta da rota publica (inclusive erro) sai sem cache, fora de buscador e sem Referer.
export function cabecalhosPublicos(
  _req: Request,
  res: Response,
  next: NextFunction,
): void {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Robots-Tag', 'noindex');
  res.setHeader('Referrer-Policy', 'no-referrer');
  next();
}
