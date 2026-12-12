import { Body, Controller, Header, Post } from '@nestjs/common';
import { UsuarioAtual, type UsuarioAutenticado } from '../auth/jwt-auth.guard';
import { Papeis } from '../auth/papeis';
import { RequerModulo } from '../modulos/requer-modulo';
import { TenantPrismaService } from '../prisma/tenant-prisma.service';
import { RescisaoDto } from './rescisoes-dto';
import { RescisoesService } from './rescisoes.service';
import { gravarFolha } from './gravacao-folha';

@RequerModulo('FOLHA')
@Papeis('ADMIN', 'ANALISTA')
@Controller('folha/rescisoes')
export class RescisoesController {
  constructor(
    private readonly tenant: TenantPrismaService,
    private readonly rescisoes: RescisoesService,
  ) {}

  @Post('simular')
  @Header('Cache-Control', 'no-store')
  simular(@UsuarioAtual() ator: UsuarioAutenticado, @Body() dto: RescisaoDto) {
    return this.tenant.run(
      ator.escritorioId,
      (tx) => this.rescisoes.simular(tx, ator, dto),
      { usuarioId: ator.usuarioId },
    );
  }

  // Grava o cálculo e nada mais: desligar a pessoa continua sendo ação do módulo Pessoas.
  @Post()
  @Header('Cache-Control', 'no-store')
  criar(@UsuarioAtual() ator: UsuarioAutenticado, @Body() dto: RescisaoDto) {
    return gravarFolha(this.tenant, ator, (tx) =>
      this.rescisoes.criar(tx, ator, dto),
    );
  }
}
