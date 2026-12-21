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
import { Papeis } from '../../auth/papeis';
import {
  UsuarioAtual,
  type UsuarioAutenticado,
} from '../../auth/jwt-auth.guard';
import { RequerModulo } from '../../modulos/requer-modulo';
import { AplicarFeriasColetivasService } from './aplicar-ferias-coletivas.service';
import { FeriasColetivasService } from './ferias-coletivas.service';
import {
  CriarFeriasColetivasDto,
  ListarFeriasColetivasDto,
  RegistrarAvisoDto,
} from './dto';

// Ferias coletivas tem data de escritorio: nao cacheia. Modulo FERIAS para todas as rotas; ADMIN e ANALISTA.
const SEM_CACHE = () => Header('Cache-Control', 'no-store');

@RequerModulo('FERIAS')
@Papeis('ADMIN', 'ANALISTA')
@Controller('ferias-coletivas')
export class FeriasColetivasController {
  constructor(
    private readonly campanhas: FeriasColetivasService,
    private readonly aplicacao: AplicarFeriasColetivasService,
  ) {}

  @Post()
  @SEM_CACHE()
  criar(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Body() dto: CriarFeriasColetivasDto,
  ) {
    return this.campanhas.criar(usuario.escritorioId, usuario.usuarioId, dto);
  }

  @Get()
  @SEM_CACHE()
  listar(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Query() consulta: ListarFeriasColetivasDto,
  ) {
    return this.campanhas.listar(
      usuario.escritorioId,
      usuario.usuarioId,
      consulta,
    );
  }

  @Get(':id')
  @SEM_CACHE()
  obter(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.campanhas.obter(usuario.escritorioId, usuario.usuarioId, id);
  }

  @Post(':id/avisos')
  @HttpCode(HttpStatus.OK)
  @SEM_CACHE()
  registrarAviso(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RegistrarAvisoDto,
  ) {
    return this.campanhas.registrarAviso(
      usuario.escritorioId,
      usuario.usuarioId,
      id,
      dto,
    );
  }

  @Post(':id/aplicar')
  @HttpCode(HttpStatus.OK)
  @SEM_CACHE()
  aplicar(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.aplicacao.aplicar(usuario.escritorioId, usuario.usuarioId, id);
  }

  @Post(':id/cancelar')
  @HttpCode(HttpStatus.OK)
  @SEM_CACHE()
  cancelar(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.campanhas.cancelar(usuario.escritorioId, usuario.usuarioId, id);
  }
}
