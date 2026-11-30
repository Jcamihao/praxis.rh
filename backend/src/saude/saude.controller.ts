import { Controller, Get } from '@nestjs/common';
import { Publica } from '../auth/jwt-auth.guard';

// Publico por natureza (sem JWT). Sem checagem de banco nesta tarefa.
@Controller('saude')
export class SaudeController {
  @Publica()
  @Get()
  saude() {
    return { status: 'ok' };
  }
}
