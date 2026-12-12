import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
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
import { CatService } from './cat.service';
import { CriarCatDto, ListarCatsDto } from './dto-cat';

// Rotas da CAT (design fase 2, task 8).
@RequerModulo('DP')
@Papeis('ADMIN', 'ANALISTA')
@Controller('dp/cats')
export class CatsController {
  constructor(
    private readonly tenant: TenantPrismaService,
    private readonly cats: CatService,
  ) {}

  @Post()
  @Header('Cache-Control', 'no-store')
  criar(@UsuarioAtual() ator: UsuarioAutenticado, @Body() dto: CriarCatDto) {
    return gravarFolha(this.tenant, ator, (tx) =>
      this.cats.criar(tx, ator, dto),
    );
  }

  @Get()
  @Header('Cache-Control', 'no-store')
  listar(
    @UsuarioAtual() ator: UsuarioAutenticado,
    @Query() dto: ListarCatsDto,
  ) {
    return this.tenant.run(
      ator.escritorioId,
      (tx) => this.cats.listar(tx, ator, dto),
      { usuarioId: ator.usuarioId },
    );
  }

  @HttpCode(200)
  @Post(':id/enviar')
  @Header('Cache-Control', 'no-store')
  enviar(
    @UsuarioAtual() ator: UsuarioAutenticado,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return gravarFolha(this.tenant, ator, (tx) =>
      this.cats.enviar(tx, ator, id),
    );
  }
}
