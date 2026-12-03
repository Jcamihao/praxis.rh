import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import type { Response } from 'express';

// Limite do candidato (429). A espera em segundos vai no cabecalho Retry-After.
export class LimitePublicoException extends HttpException {
  constructor(readonly esperaSegundos: number) {
    super(
      {
        statusCode: HttpStatus.TOO_MANY_REQUESTS,
        message: 'Muitas tentativas. Tente mais tarde.',
      },
      HttpStatus.TOO_MANY_REQUESTS,
    );
  }
}

@Catch(LimitePublicoException)
export class LimitePublicoFilter implements ExceptionFilter {
  catch(erro: LimitePublicoException, host: ArgumentsHost): void {
    const res = host.switchToHttp().getResponse<Response>();
    res.setHeader('Retry-After', String(erro.esperaSegundos));
    res.status(HttpStatus.TOO_MANY_REQUESTS).json(erro.getResponse());
  }
}
