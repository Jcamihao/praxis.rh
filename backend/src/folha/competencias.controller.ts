import {
  Body,
  Controller,
  Get,
  Header,
  HttpException,
  InternalServerErrorException,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { UsuarioAtual, type UsuarioAutenticado } from '../auth/jwt-auth.guard';
import { Papeis } from '../auth/papeis';
import type { Ator } from '../comum/ator';
import { RequerModulo } from '../modulos/requer-modulo';
import { TenantPrismaService } from '../prisma/tenant-prisma.service';
import {
  AbrirCompetenciaDto,
  CorrigirConsolidacaoDto,
  ListarCompetenciasDto,
} from './competencia-dto';
import { CompetenciasService } from './competencias.service';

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
    return this.gravar(ator, (tx) =>
      this.competencias.abrir(tx, ator, dto.empresaClienteId, dto),
    );
  }

  @Post('competencias/:id/consolidar')
  @Header('Cache-Control', 'no-store')
  consolidar(
    @UsuarioAtual() ator: UsuarioAutenticado,
    @Param('id', ParseUUIDPipe) competenciaId: string,
  ) {
    return this.gravar(ator, (tx) =>
      this.competencias.consolidar(tx, ator, competenciaId),
    );
  }

  @Patch('consolidacoes/:id')
  @Header('Cache-Control', 'no-store')
  corrigirLancamento(
    @UsuarioAtual() ator: UsuarioAutenticado,
    @Param('id', ParseUUIDPipe) consolidacaoId: string,
    @Body() dto: CorrigirConsolidacaoDto,
  ) {
    return this.gravar(ator, (tx) =>
      this.competencias.corrigirLancamento(tx, ator, consolidacaoId, dto),
    );
  }

  private async gravar<T>(
    ator: Ator,
    executar: (tx: Prisma.TransactionClient) => Promise<T>,
  ) {
    let prontoParaCommit = false;
    try {
      return await this.tenant.run(
        ator.escritorioId,
        async (tx) => {
          const recibo = await executar(tx);
          prontoParaCommit = true;
          return recibo;
        },
        { usuarioId: ator.usuarioId },
      );
    } catch (erro) {
      if (prontoParaCommit) {
        throw new InternalServerErrorException(
          'resultado da gravacao desconhecido. confira na tela',
          { cause: erro },
        );
      }
      if (erro instanceof HttpException) throw erro;
      throw new InternalServerErrorException('gravacao nao realizada', {
        cause: erro,
      });
    }
  }
}
