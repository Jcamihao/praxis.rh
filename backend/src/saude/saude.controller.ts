import { Controller, Get } from '@nestjs/common';

// Publico por natureza. Sem checagem de banco nesta tarefa: o Prisma entra na Tarefa 3.
@Controller('saude')
export class SaudeController {
  @Get()
  saude() {
    return { status: 'ok' };
  }
}
