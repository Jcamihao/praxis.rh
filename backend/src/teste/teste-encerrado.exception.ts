import { HttpException, HttpStatus } from '@nestjs/common';

// 402 do teste encerrado: vale para login, renovar e toda rota autenticada. Sair tambem responde 402
// (o logout some no cliente). Rotas @Publica ficam fora (candidato, aceitar convite).
export class TesteEncerradoException extends HttpException {
  constructor() {
    super(
      {
        statusCode: HttpStatus.PAYMENT_REQUIRED,
        message: 'teste encerrado',
        codigo: 'TESTE_ENCERRADO',
      },
      HttpStatus.PAYMENT_REQUIRED,
    );
  }
}
