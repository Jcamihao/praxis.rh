import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import { UsuarioAtual, type UsuarioAutenticado } from '../auth/jwt-auth.guard';
import { RequerModulo } from '../modulos/requer-modulo';
import { CriarAusenciaDto, ListarPedidosDto, RecusarPedidoDto } from './dto';
import { PedidosAusenciaService } from './pedidos-ausencia.service';
import { Papeis } from '../auth/papeis';

// Pedido tem observacao e motivo de saude: toda resposta e nao cacheada.
const SEM_CACHE = () => Header('Cache-Control', 'no-store');

// Modulo FERIAS. Papel: ADMIN e ANALISTA. Rotas fixas ('pedidos') antes das dinamicas (':id/...').
@RequerModulo('FERIAS')
@Papeis('ADMIN', 'ANALISTA')
@Controller('ausencias')
export class PedidosAusenciaController {
  constructor(private readonly pedidos: PedidosAusenciaService) {}

  @Post('pedidos')
  @SEM_CACHE()
  pedir(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Body() dto: CriarAusenciaDto,
  ) {
    return this.pedidos.pedir(usuario.escritorioId, usuario.usuarioId, dto);
  }

  @Get('pedidos')
  @SEM_CACHE()
  listar(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Query() consulta: ListarPedidosDto,
  ) {
    return this.pedidos.listar(
      usuario.escritorioId,
      usuario.usuarioId,
      consulta,
    );
  }

  @Post(':id/aprovar')
  @HttpCode(HttpStatus.OK)
  @SEM_CACHE()
  aprovar(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.pedidos.aprovar(usuario.escritorioId, usuario.usuarioId, id);
  }

  @Post(':id/recusar')
  @HttpCode(HttpStatus.OK)
  @SEM_CACHE()
  recusar(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RecusarPedidoDto,
  ) {
    return this.pedidos.recusar(
      usuario.escritorioId,
      usuario.usuarioId,
      id,
      dto?.motivo,
    );
  }

  @Post(':id/desfazer-decisao')
  @HttpCode(HttpStatus.OK)
  @SEM_CACHE()
  desfazerDecisao(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.pedidos.desfazerDecisao(
      usuario.escritorioId,
      usuario.usuarioId,
      id,
    );
  }
}
