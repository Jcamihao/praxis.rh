import {
  Body,
  Controller,
  Get,
  Header,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Res,
} from '@nestjs/common';
import type { Response } from 'express';
import { UsuarioAtual, type UsuarioAutenticado } from '../auth/jwt-auth.guard';
import { Papeis } from '../auth/papeis';
import { RequerModulo } from '../modulos/requer-modulo';
import { TenantPrismaService } from '../prisma/tenant-prisma.service';
import { AdiantamentosService } from './adiantamentos.service';
import { CriarAdiantamentoDto } from './calculo-dto';
import { CalculoService } from './calculo.service';
import { gravarFolha } from './gravacao-folha';
import { HoleriteService } from './holerite.service';
import { escolherFormato } from './holerite-formato';

@RequerModulo('FOLHA')
@Papeis('ADMIN', 'ANALISTA')
@Controller('folha')
export class LinhasController {
  constructor(
    private readonly tenant: TenantPrismaService,
    private readonly calculo: CalculoService,
    private readonly adiantamentos: AdiantamentosService,
    private readonly holerites: HoleriteService,
  ) {}

  // Compoe (ou recompoe) as linhas da competencia. Resposta curta de recibo: os numeros ficam
  // no GET /linhas, que e a leitura auditada.
  @Post('competencias/:id/calcular')
  @Header('Cache-Control', 'no-store')
  calcular(
    @UsuarioAtual() ator: UsuarioAutenticado,
    @Param('id', ParseUUIDPipe) competenciaId: string,
  ) {
    return gravarFolha(this.tenant, ator, (tx) =>
      this.calculo.calcular(tx, ator, competenciaId),
    );
  }

  @Get('competencias/:id/linhas')
  @Header('Cache-Control', 'no-store')
  listar(
    @UsuarioAtual() ator: UsuarioAutenticado,
    @Param('id', ParseUUIDPipe) competenciaId: string,
  ) {
    return this.tenant.run(
      ator.escritorioId,
      (tx) => this.calculo.listar(tx, ator, competenciaId),
      { usuarioId: ator.usuarioId },
    );
  }

  // Holerite da linha: JSON (padrao) ou ?formato=pdf. Cada abertura gera LEU; sem cache.
  @Get('linhas/:id/holerite')
  @Header('Cache-Control', 'no-store')
  @Header('Pragma', 'no-cache')
  async holerite(
    @UsuarioAtual() ator: UsuarioAutenticado,
    @Param('id', ParseUUIDPipe) linhaId: string,
    @Query('formato') formato: string | undefined,
    @Res({ passthrough: true }) res: Response,
  ) {
    if (escolherFormato(formato) === 'json') {
      return this.holerites.abrir(ator, linhaId);
    }
    const { bytes, nomeArquivo } = await this.holerites.pdf(ator, linhaId);
    res.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${nomeArquivo}"`,
    });
    return bytes;
  }

  @Post('competencias/:id/adiantamentos')
  @Header('Cache-Control', 'no-store')
  criarAdiantamento(
    @UsuarioAtual() ator: UsuarioAutenticado,
    @Param('id', ParseUUIDPipe) competenciaId: string,
    @Body() dto: CriarAdiantamentoDto,
  ) {
    return gravarFolha(this.tenant, ator, (tx) =>
      this.adiantamentos.criar(tx, ator, competenciaId, dto),
    );
  }
}
