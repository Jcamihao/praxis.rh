import { Body, Controller, Get, Header, Post, Query } from '@nestjs/common';
import { UsuarioAtual, type UsuarioAutenticado } from '../auth/jwt-auth.guard';
import { Papeis } from '../auth/papeis';
import { RequerModulo } from '../modulos/requer-modulo';
import { TenantPrismaService } from '../prisma/tenant-prisma.service';
import { LancarParcelaDecimoDto, ProgressaoDecimoDto } from './decimo-dto';
import { DecimoService } from './decimo.service';
import { gravarFolha } from './gravacao-folha';

@RequerModulo('FOLHA')
@Papeis('ADMIN', 'ANALISTA')
@Controller('folha/decimo-terceiro')
export class DecimoController {
  constructor(
    private readonly tenant: TenantPrismaService,
    private readonly decimo: DecimoService,
  ) {}

  @Get('progressao')
  @Header('Cache-Control', 'no-store')
  progressao(
    @UsuarioAtual() ator: UsuarioAutenticado,
    @Query() dto: ProgressaoDecimoDto,
  ) {
    return this.tenant.run(
      ator.escritorioId,
      (tx) => this.decimo.progressao(tx, ator, dto),
      { usuarioId: ator.usuarioId },
    );
  }

  @Get('parcelas')
  @Header('Cache-Control', 'no-store')
  parcelas(
    @UsuarioAtual() ator: UsuarioAutenticado,
    @Query() dto: ProgressaoDecimoDto,
  ) {
    return this.tenant.run(
      ator.escritorioId,
      (tx) => this.decimo.parcelas(tx, ator, dto),
      { usuarioId: ator.usuarioId },
    );
  }

  @Post('parcelas')
  @Header('Cache-Control', 'no-store')
  lancarParcela(
    @UsuarioAtual() ator: UsuarioAutenticado,
    @Body() dto: LancarParcelaDecimoDto,
  ) {
    return gravarFolha(this.tenant, ator, (tx) =>
      this.decimo.lancar(tx, ator, dto),
    );
  }
}
