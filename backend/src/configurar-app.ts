import { ValidationPipe } from '@nestjs/common';
import { NestExpressApplication } from '@nestjs/platform-express';
import type { NextFunction, Request, Response } from 'express';
import helmet from 'helmet';
import { cabecalhosPublicos } from './publico/cabecalhos';

// A API e so JSON: sem os parsers padrao do Nest (json + urlencoded). main.ts e TODO teste que
// cria o app passam isto, e configurarApp registra so o json.
export const OPCOES_APP = { bodyParser: false } as const;

// JSON muito aninhado estoura a pilha (ValidationPipe recursivo = 500). Conta a profundidade
// de [ e { fora de strings ANTES do JSON.parse; acima do teto = 400. O(n), sem alocar.
const PROFUNDIDADE_MAXIMA = 32;
export function profundidadeExcede(buf: Buffer, max = PROFUNDIDADE_MAXIMA) {
  let nivel = 0;
  let emString = false;
  for (let i = 0; i < buf.length; i++) {
    const c = buf[i];
    if (emString) {
      if (c === 0x5c)
        i++; // \ escapa o proximo byte
      else if (c === 0x22) emString = false;
    } else if (c === 0x22) emString = true;
    else if (c === 0x5b || c === 0x7b) {
      if (++nivel > max) return true;
    } else if (c === 0x5d || c === 0x7d) nivel--;
  }
  return false;
}

const CORPO_400 = {
  statusCode: 400,
  message: 'JSON invalido',
  error: 'Bad Request',
};
const CORPO_413 = {
  statusCode: 413,
  message: 'Corpo muito grande',
  error: 'Payload Too Large',
};
const CORPO_415_CHARSET = {
  statusCode: 415,
  message: 'Use application/json com charset utf-8',
  error: 'Unsupported Media Type',
};
const CORPO_415 = {
  statusCode: 415,
  message: 'Use application/json',
  error: 'Unsupported Media Type',
};

// O contador de profundidade conta BYTES: em utf-16 o byte 0x5b/0x22 aparece em outro lugar e
// burla o teto. Entao so JSON em utf-8 passa (outro charset = 415, antes do parser).
const charsetRecusado = (contentType = '') =>
  [...contentType.matchAll(/;\s*charset\s*=\s*"?([^";]*)"?/gi)].some(
    (m) => m[1].trim().toLowerCase() !== 'utf-8',
  );

// Upload do candidato vai em multipart (o unico corpo que nao e JSON).
const ROTA_UPLOAD_PUBLICO = /^\/publico\/admissao\/documentos\/[^/]+$/;
const ehUploadPublico = (req: Request) =>
  ROTA_UPLOAD_PUBLICO.test(req.path) && Boolean(req.is('multipart/form-data'));

export function configurarApp(app: NestExpressApplication): void {
  app.use('/publico', cabecalhosPublicos);
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );
  app.disable('x-powered-by');
  app.use(helmet());
  app.use((req: Request, res: Response, next: NextFunction) =>
    req.is('json') && charsetRecusado(req.headers['content-type'])
      ? res.status(415).json(CORPO_415_CHARSET)
      : next(),
  );
  // JSON ate 1 MB (acima = 413), profundidade ate 32 (acima = 400).
  app.useBodyParser('json', {
    limit: '1mb',
    verify: (_req: unknown, _res: unknown, buf: Buffer) => {
      if (profundidadeExcede(buf)) throw new Error('JSON profundo demais');
    },
  });
  // Corpo que nao e JSON nao foi lido por parser nenhum: 415, nunca processado.
  app.use((req: Request, res: Response, next: NextFunction) =>
    req.body === undefined &&
    !ehUploadPublico(req) &&
    (Number(req.headers['content-length'] ?? 0) > 0 ||
      req.headers['transfer-encoding'] !== undefined)
      ? res.status(415).json(CORPO_415)
      : next(),
  );
  // Todo erro do body-parser: corpo FIXO, sem log e sem stack. A mensagem original pode trazer
  // trecho do corpo (senha). 413 continua 413; o resto vira 400.
  app.use(
    (
      err: { type?: unknown; status?: number },
      _req: unknown,
      res: Response,
      next: NextFunction,
    ) => {
      const status = Number(err?.status);
      const doParser =
        typeof err?.type === 'string' || (status >= 400 && status < 500);
      if (!doParser) return next(err);
      if (status === 413) return res.status(413).json(CORPO_413);
      return res.status(400).json(CORPO_400);
    },
  );
}
