import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Header,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { UsuarioAtual, type UsuarioAutenticado } from '../auth/jwt-auth.guard';
import { Papeis } from '../auth/papeis';
import { gravarFolha } from '../folha/gravacao-folha';
import { RequerModulo } from '../modulos/requer-modulo';
import { TenantPrismaService } from '../prisma/tenant-prisma.service';
import { AtualizarPgrDto, CriarPgrDto, ListarPgrDto } from './dto-pgr';
import { PgrService } from './pgr.service';

// Rotas do PGR resumido (design fase 2, task 9): so ADMIN escreve (inventario de riscos);
// leitura e de quem ve o DP.
@RequerModulo('DP')
@Papeis('ADMIN')
@Controller('dp/pgr')
export class PgrController {
  constructor(
    private readonly tenant: TenantPrismaService,
    private readonly pgr: PgrService,
  ) {}

  @Post()
  @Header('Cache-Control', 'no-store')
  criar(@UsuarioAtual() ator: UsuarioAutenticado, @Body() dto: CriarPgrDto) {
    return gravarFolha(this.tenant, ator, (tx) =>
      this.pgr.criar(tx, ator, dto),
    );
  }

  @Patch(':id')
  @Header('Cache-Control', 'no-store')
  atualizar(
    @UsuarioAtual() ator: UsuarioAutenticado,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AtualizarPgrDto,
  ) {
    return gravarFolha(this.tenant, ator, (tx) =>
      this.pgr.atualizar(tx, ator, id, dto),
    );
  }

  @Post(':id/assinar')
  @Header('Cache-Control', 'no-store')
  assinar(
    @UsuarioAtual() ator: UsuarioAutenticado,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return gravarFolha(this.tenant, ator, (tx) =>
      this.pgr.assinar(tx, ator, id),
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
      (tx) => this.pgr.assinatura(tx, ator, id),
      { usuarioId: ator.usuarioId },
    );
    if (!assinatura) throw new NotFoundException('pgr sem assinatura');
    return assinatura;
  }

  @Get()
  @Header('Cache-Control', 'no-store')
  listar(@UsuarioAtual() ator: UsuarioAutenticado, @Query() dto: ListarPgrDto) {
    if (!dto.empresaClienteId) {
      throw new BadRequestException('empresaClienteId obrigatorio');
    }
    return this.tenant.run(
      ator.escritorioId,
      (tx) => this.pgr.listar(tx, ator, dto.empresaClienteId),
      { usuarioId: ator.usuarioId },
    );
  }
}
