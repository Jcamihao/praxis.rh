import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import type { Response } from 'express';

// Limite excedido (429). A espera em segundos vai no cabecalho Retry-After.
export class LimiteExcedidoException extends HttpException {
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

@Catch(LimiteExcedidoException)
export class LimiteExcedidoFilter implements ExceptionFilter {
  catch(erro: LimiteExcedidoException, host: ArgumentsHost): void {
    const res = host.switchToHttp().getResponse<Response>();
    res.setHeader('Retry-After', String(erro.esperaSegundos));
    res.status(HttpStatus.TOO_MANY_REQUESTS).json(erro.getResponse());
  }
}
