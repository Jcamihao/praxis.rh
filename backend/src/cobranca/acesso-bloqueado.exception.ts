import { HttpException, HttpStatus } from '@nestjs/common';

export type CodigoBloqueioAssinatura =
  'ASSINATURA_ATRASADA' | 'ASSINATURA_CANCELADA' | 'ASSINATURA_SOMENTE_LEITURA';

const MENSAGENS: Record<CodigoBloqueioAssinatura, string> = {
  ASSINATURA_ATRASADA: 'assinatura em atraso',
  ASSINATURA_CANCELADA: 'assinatura cancelada',
  ASSINATURA_SOMENTE_LEITURA: 'assinatura em somente leitura',
};

// 402 com codigo, no mesmo formato do TESTE_ENCERRADO. urlPagamento vem da fatura, nunca do cliente.
export class AssinaturaBloqueadaException extends HttpException {
  constructor(codigo: CodigoBloqueioAssinatura, urlPagamento: string | null) {
    super(
      {
        statusCode: HttpStatus.PAYMENT_REQUIRED,
        message: MENSAGENS[codigo],
        codigo,
        urlPagamento,
      },
      HttpStatus.PAYMENT_REQUIRED,
    );
  }
}
