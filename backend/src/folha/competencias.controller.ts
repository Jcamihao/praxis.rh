import {
  Body,
  Controller,
  Get,
  Header,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { UsuarioAtual, type UsuarioAutenticado } from '../auth/jwt-auth.guard';
import { Papeis } from '../auth/papeis';
import { RequerModulo } from '../modulos/requer-modulo';
import { TenantPrismaService } from '../prisma/tenant-prisma.service';
import {
  AbrirCompetenciaDto,
  CorrigirConsolidacaoDto,
  ListarCompetenciasDto,
  ReabrirCompetenciaDto,
} from './competencia-dto';
import { CompetenciasService } from './competencias.service';
import { gravarFolha } from './gravacao-folha';

@RequerModulo('FOLHA')
@Papeis('ADMIN', 'ANALISTA')
@Controller('folha')
export class CompetenciasController {
  constructor(
    private readonly tenant: TenantPrismaService,
    private readonly competencias: CompetenciasService,
  ) {}

  @Get('competencias')
  @Header('Cache-Control', 'no-store')
  listar(
    @UsuarioAtual() ator: UsuarioAutenticado,
    @Query() dto: ListarCompetenciasDto,
  ) {
    return this.tenant.run(
      ator.escritorioId,
      (tx) => this.competencias.listar(tx, ator, dto.empresaClienteId, dto.ano),
      { usuarioId: ator.usuarioId },
    );
  }

  @Post('competencias')
  @Header('Cache-Control', 'no-store')
  abrir(
    @UsuarioAtual() ator: UsuarioAutenticado,
    @Body() dto: AbrirCompetenciaDto,
  ) {
    return gravarFolha(this.tenant, ator, (tx) =>
      this.competencias.abrir(tx, ator, dto.empresaClienteId, dto),
    );
  }

  @Post('competencias/:id/consolidar')
  @Header('Cache-Control', 'no-store')
  consolidar(
    @UsuarioAtual() ator: UsuarioAutenticado,
    @Param('id', ParseUUIDPipe) competenciaId: string,
  ) {
    return gravarFolha(this.tenant, ator, (tx) =>
      this.competencias.consolidar(tx, ator, competenciaId),
    );
  }

  @Post('competencias/:id/fechar')
  @Header('Cache-Control', 'no-store')
  fechar(
    @UsuarioAtual() ator: UsuarioAutenticado,
    @Param('id', ParseUUIDPipe) competenciaId: string,
  ) {
    return gravarFolha(this.tenant, ator, (tx) =>
      this.competencias.fechar(tx, ator, competenciaId),
    );
  }

  @Post('competencias/:id/reabrir')
  @Header('Cache-Control', 'no-store')
  reabrir(
    @UsuarioAtual() ator: UsuarioAutenticado,
    @Param('id', ParseUUIDPipe) competenciaId: string,
    @Body() dto: ReabrirCompetenciaDto,
  ) {
    return gravarFolha(this.tenant, ator, (tx) =>
      this.competencias.reabrir(tx, ator, competenciaId, dto),
    );
  }

  @Patch('consolidacoes/:id')
  @Header('Cache-Control', 'no-store')
  corrigirLancamento(
    @UsuarioAtual() ator: UsuarioAutenticado,
    @Param('id', ParseUUIDPipe) consolidacaoId: string,
    @Body() dto: CorrigirConsolidacaoDto,
  ) {
    return gravarFolha(this.tenant, ator, (tx) =>
      this.competencias.corrigirLancamento(tx, ator, consolidacaoId, dto),
    );
  }
}
