import {
  Body,
  Controller,
  Get,
  Header,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import { UsuarioAtual, type UsuarioAutenticado } from '../auth/jwt-auth.guard';
import { Papeis } from '../auth/papeis';
import { RequerModulo } from '../modulos/requer-modulo';
import { TenantPrismaService } from '../prisma/tenant-prisma.service';
import { AdiantamentosService } from './adiantamentos.service';
import { CriarAdiantamentoDto } from './calculo-dto';
import { CalculoService } from './calculo.service';
import { gravarFolha } from './gravacao-folha';

@RequerModulo('FOLHA')
@Papeis('ADMIN', 'ANALISTA')
@Controller('folha')
export class LinhasController {
  constructor(
    private readonly tenant: TenantPrismaService,
    private readonly calculo: CalculoService,
    private readonly adiantamentos: AdiantamentosService,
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
