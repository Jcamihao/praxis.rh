import { Controller, Get } from '@nestjs/common';
import { RequerModulo } from '../modulos/requer-modulo';
import { Papeis } from '../auth/papeis';

// Todas as rotas /folha/* so existem com o modulo FOLHA contratado (403 no padrao dos contratos).
// A rota de existência existe para os e2es da flag; o calculo chega nas tasks do plano da fase A.
@RequerModulo('FOLHA')
@Papeis('ADMIN', 'ANALISTA')
@Controller('folha')
export class FolhaController {
  @Get('health')
  health() {
    return { modulo: 'FOLHA' };
  }
}
