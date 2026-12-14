import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Res,
} from '@nestjs/common';
import type { Response } from 'express';
import { UsuarioAtual, type UsuarioAutenticado } from '../auth/jwt-auth.guard';
import { Papeis } from '../auth/papeis';
import { gravarFolha } from '../folha/gravacao-folha';
import { RequerModulo } from '../modulos/requer-modulo';
import { TenantPrismaService } from '../prisma/tenant-prisma.service';
import { AsoService } from './aso.service';
import { AnexarAsoDto, CriarAsoDto, ListarAsosDto } from './dto-aso';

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

  // Assinar e so do ADMIN (o metodo vence o @Papeis da classe). Medico/profissional de saude
  // nao e um papel do sistema: a confirmacao e do ADMIN autenticado.
  @Papeis('ADMIN')
  @Post(':id/assinar')
  @Header('Cache-Control', 'no-store')
  assinar(
    @UsuarioAtual() ator: UsuarioAutenticado,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return gravarFolha(this.tenant, ator, (tx) =>
      this.asos.assinar(tx, ator, id),
    );
  }

  @Get(':id/assinatura')
  @Header('Cache-Control', 'no-store')
  async assinatura(
    @UsuarioAtual() ator: UsuarioAutenticado,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    const assinatura = await this.tenant.run(
      ator.escritorioId,
      (tx) => this.asos.assinatura(tx, ator, id),
      { usuarioId: ator.usuarioId },
    );
    if (!assinatura) throw new NotFoundException('aso sem assinatura');
    return assinatura;
  }

  @HttpCode(200)
  @Post(':id/anexo')
  @Header('Cache-Control', 'no-store')
  anexar(
    @UsuarioAtual() ator: UsuarioAutenticado,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AnexarAsoDto,
  ) {
    return gravarFolha(this.tenant, ator, (tx) =>
      this.asos.anexar(tx, ator, id, dto),
    );
  }

  @Get(':id/anexo')
  async anexo(
    @UsuarioAtual() ator: UsuarioAutenticado,
    @Param('id', ParseUUIDPipe) id: string,
    @Res() res: Response,
  ) {
    const { conteudo, mime } = await this.tenant.run(
      ator.escritorioId,
      (tx) => this.asos.anexoConteudo(tx, ator, id),
      { usuarioId: ator.usuarioId },
    );
    res
      .status(200)
      .setHeader('Cache-Control', 'no-store')
      .type(mime)
      .setHeader('Content-Disposition', `inline; filename="aso-${id}.bin"`)
      .end(Buffer.from(conteudo));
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
