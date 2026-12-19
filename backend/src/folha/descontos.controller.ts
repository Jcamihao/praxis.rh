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
import { RequerModulo } from '../modulos/requer-modulo';
import { TenantPrismaService } from '../prisma/tenant-prisma.service';
import { CriarDescontoDto, ListarDescontosDto } from './descontos-dto';
import { DescontosFolhaService } from './descontos.service';
import { gravarFolha } from './gravacao-folha';

// Proposta: ANALISTA e ADMIN. Aprovar e cancelar: so ADMIN (o metodo sobrescreve a classe).
@RequerModulo('FOLHA')
@Papeis('ADMIN', 'ANALISTA')
@Controller('folha')
export class DescontosFolhaController {
  constructor(
    private readonly tenant: TenantPrismaService,
    private readonly descontos: DescontosFolhaService,
  ) {}

  @Post('descontos')
  @Header('Cache-Control', 'no-store')
  propor(
    @UsuarioAtual() ator: UsuarioAutenticado,
    @Body() dto: CriarDescontoDto,
  ) {
    return gravarFolha(this.tenant, ator, (tx) =>
      this.descontos.propor(tx, ator, dto),
    );
  }

  @Get('descontos')
  @Header('Cache-Control', 'no-store')
  listar(
    @UsuarioAtual() ator: UsuarioAutenticado,
    @Query() dto: ListarDescontosDto,
  ) {
    return this.tenant.run(
      ator.escritorioId,
      (tx) => this.descontos.listar(tx, ator, dto),
      { usuarioId: ator.usuarioId },
    );
  }

  @Post('descontos/:id/aprovar')
  @Papeis('ADMIN')
  @Header('Cache-Control', 'no-store')
  aprovar(
    @UsuarioAtual() ator: UsuarioAutenticado,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return gravarFolha(this.tenant, ator, (tx) =>
      this.descontos.aprovar(tx, ator, id),
    );
  }

  @Post('descontos/:id/cancelar')
  @Papeis('ADMIN')
  @Header('Cache-Control', 'no-store')
  cancelar(
    @UsuarioAtual() ator: UsuarioAutenticado,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return gravarFolha(this.tenant, ator, (tx) =>
      this.descontos.cancelar(tx, ator, id),
    );
  }
}
