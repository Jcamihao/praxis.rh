import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { UsuarioAtual, type UsuarioAutenticado } from '../auth/jwt-auth.guard';
import { RequerModulo } from '../modulos/requer-modulo';
import { AusenciasService } from './ausencias.service';
import {
  AtualizarAusenciaDto,
  CalendarioDto,
  CriarAusenciaDto,
  ListarAusenciasDto,
} from './dto';
import { modoDoCalendario } from './regras';
import { Papeis } from '../auth/papeis';

// Ausencia tem observacao de saude: toda resposta e nao cacheada.
const SEM_CACHE = () => Header('Cache-Control', 'no-store');

// Modulo FERIAS para todas as rotas. Papel: ADMIN e ANALISTA. 'calendario' vem antes de ':id'.
@RequerModulo('FERIAS')
@Papeis('ADMIN', 'ANALISTA')
@Controller('ausencias')
export class AusenciasController {
  constructor(private readonly ausencias: AusenciasService) {}

  @Post()
  @SEM_CACHE()
  criar(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Body() dto: CriarAusenciaDto,
  ) {
    return this.ausencias.criar(usuario.escritorioId, usuario.usuarioId, dto);
  }

  @Get('calendario')
  @SEM_CACHE()
  calendario(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Query() consulta: CalendarioDto,
  ) {
    const modo = modoDoCalendario(consulta);
    if (modo.modo === 'mes') {
      return this.ausencias.calendario(
        usuario.escritorioId,
        usuario.usuarioId,
        {
          mes: modo.mes,
          empresaClienteId: consulta.empresaClienteId,
        },
      );
    }
    return this.ausencias.janela(
      usuario.escritorioId,
      usuario.usuarioId,
      modo.de,
      modo.ate,
      consulta.empresaClienteId,
    );
  }

  @Get()
  @SEM_CACHE()
  listar(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Query() consulta: ListarAusenciasDto,
  ) {
    return this.ausencias.listar(
      usuario.escritorioId,
      usuario.usuarioId,
      consulta,
    );
  }

  @Patch(':id')
  @SEM_CACHE()
  atualizar(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AtualizarAusenciaDto,
  ) {
    return this.ausencias.atualizar(
      usuario.escritorioId,
      usuario.usuarioId,
      id,
      dto,
    );
  }

  @Post(':id/registrar')
  @HttpCode(HttpStatus.OK)
  @SEM_CACHE()
  registrar(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.ausencias.registrar(
      usuario.escritorioId,
      usuario.usuarioId,
      id,
    );
  }

  @Post(':id/cancelar')
  @HttpCode(HttpStatus.OK)
  @SEM_CACHE()
  cancelar(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.ausencias.cancelar(usuario.escritorioId, usuario.usuarioId, id);
  }
}
