import { Controller, Get, Header } from '@nestjs/common';
import { UsuarioAtual, type UsuarioAutenticado } from '../auth/jwt-auth.guard';
import { Papeis } from '../auth/papeis';
import { RequerModulo } from '../modulos/requer-modulo';
import { TenantPrismaService } from '../prisma/tenant-prisma.service';
import { AsoService } from './aso.service';

// Relatorio de saude ocupacional (design fase 2, task 5): consulta derivada sobre vinculos
// ativos, sem tabela propria e sem pendencia (anti-spam) — so o retrato do dia.
@RequerModulo('DP')
@Papeis('ADMIN', 'ANALISTA')
@Controller('dp/saude')
export class SaudeController {
  constructor(
    private readonly tenant: TenantPrismaService,
    private readonly asos: AsoService,
  ) {}

  @Get('ativos-sem-aso')
  @Header('Cache-Control', 'no-store')
  ativosSemAso(@UsuarioAtual() ator: UsuarioAutenticado) {
    return this.tenant.run(
      ator.escritorioId,
      (tx) => this.asos.ativosSemAso(tx, ator),
      { usuarioId: ator.usuarioId },
    );
  }
}
