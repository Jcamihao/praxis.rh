import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Query,
} from '@nestjs/common';
import { UsuarioAtual, type UsuarioAutenticado } from '../auth/jwt-auth.guard';
import { Papeis } from '../auth/papeis';
import { RequerModulo } from '../modulos/requer-modulo';
import { TenantPrismaService } from '../prisma/tenant-prisma.service';
import { ChecklistsService } from './checklists.service';
import { ListarChecklistsDto, MarcarPassoDto } from './dto-checklist';

// Rotas do checklist de admissao (plano fase 1, task 6). GET lista sincronizando antes (o
// estado vence/reabre derive na hora); PATCH conclui ou reabre passo, auditado. Dados de DP
// com no-store, como o resto do modulo.
@RequerModulo('DP')
@Papeis('ADMIN', 'ANALISTA')
@Controller('dp/checklists')
export class ChecklistsController {
  constructor(
    private readonly tenant: TenantPrismaService,
    private readonly checklists: ChecklistsService,
  ) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  listar(
    @UsuarioAtual() ator: UsuarioAutenticado,
    @Query() dto: ListarChecklistsDto,
  ) {
    return this.tenant.run(
      ator.escritorioId,
      (tx) => this.checklists.listar(tx, ator, dto),
      { usuarioId: ator.usuarioId },
    );
  }

  @Patch(':id/passos/:codigo')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  marcar(
    @UsuarioAtual() ator: UsuarioAutenticado,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('codigo') codigo: string,
    @Body() dto: MarcarPassoDto,
  ) {
    return this.tenant.run(
      ator.escritorioId,
      (tx) => this.checklists.marcarPasso(tx, ator, id, codigo, dto.feito),
      { usuarioId: ator.usuarioId },
    );
  }
}
