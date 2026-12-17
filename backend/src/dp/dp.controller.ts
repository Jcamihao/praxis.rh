import { Controller, Get } from '@nestjs/common';
import { RequerModulo } from '../modulos/requer-modulo';
import { Papeis } from '../auth/papeis';

// Todas as rotas /dp/* so existem com o modulo DP contratado (403 no padrao dos contratos).
// A rota de existência existe para os e2es da flag; afastamentos e checklists chegam nas
// tasks do plano da fase 1 (docs/superpowers/plans/2026-12-10-dp-fase-1.md).
@RequerModulo('DP')
@Papeis('ADMIN', 'ANALISTA')
@Controller('dp')
export class DpController {
  @Get('health')
  health() {
    return { modulo: 'DP' };
  }
}
