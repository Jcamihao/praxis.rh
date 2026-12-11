import {
  Body,
  Controller,
  Get,
  Header,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import { UsuarioAtual, type UsuarioAutenticado } from '../auth/jwt-auth.guard';
import { Papeis } from '../auth/papeis';
import { gravarFolha } from '../folha/gravacao-folha';
import { RequerModulo } from '../modulos/requer-modulo';
import { TenantPrismaService } from '../prisma/tenant-prisma.service';
import { AsoService } from './aso.service';
import { CriarAsoDto, ListarAsosDto } from './dto-aso';

// Rotas do ASO (design fase 2, task 3). Respostas sempre decifradas no service, leitura
// auditada (LEU) la mesmo; gravacao pela mesma folha transacional dos demais recursos do DP.
@RequerModulo('DP')
@Papeis('ADMIN', 'ANALISTA')
@Controller('dp/asos')
export class AsosController {
  constructor(
    private readonly tenant: TenantPrismaService,
    private readonly asos: AsoService,
  ) {}

  @Post()
  @Header('Cache-Control', 'no-store')
  criar(@UsuarioAtual() ator: UsuarioAutenticado, @Body() dto: CriarAsoDto) {
    return gravarFolha(this.tenant, ator, (tx) =>
      this.asos.criar(tx, ator, dto),
    );
  }

  @Get()
  @Header('Cache-Control', 'no-store')
  listar(
    @UsuarioAtual() ator: UsuarioAutenticado,
    @Query() dto: ListarAsosDto,
  ) {
    return this.tenant.run(
      ator.escritorioId,
      (tx) => this.asos.listar(tx, ator, dto),
      { usuarioId: ator.usuarioId },
    );
  }

  @Get(':id')
  @Header('Cache-Control', 'no-store')
  obter(
    @UsuarioAtual() ator: UsuarioAutenticado,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.tenant.run(
      ator.escritorioId,
      (tx) => this.asos.obter(tx, ator, id),
      { usuarioId: ator.usuarioId },
    );
  }
}
