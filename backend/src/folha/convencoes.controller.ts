import {
  Body,
  Controller,
  Get,
  Header,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { UsuarioAtual, type UsuarioAutenticado } from '../auth/jwt-auth.guard';
import { RequerModulo } from '../modulos/requer-modulo';
import {
  AtualizarConvencaoDto,
  CriarConvencaoDto,
  ListarConvencoesQueryDto,
} from './convencoes-dto';
import { ConvencoesService } from './convencoes.service';
import { Papeis } from '../auth/papeis';

// Convenções coletivas do escritório. Sem DELETE por rota: vigencia se encerra com `ate`.
const SEM_CACHE = () => Header('Cache-Control', 'no-store');

@RequerModulo('FOLHA')
@Papeis('ADMIN', 'ANALISTA')
@Controller('folha/convencoes')
export class ConvencoesController {
  constructor(private readonly convencoes: ConvencoesService) {}

  @Get()
  @SEM_CACHE()
  listar(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Query() query: ListarConvencoesQueryDto,
  ) {
    return this.convencoes.listar(
      usuario.escritorioId,
      usuario.usuarioId,
      query.empresaClienteId,
    );
  }

  @Get(':id')
  @SEM_CACHE()
  obter(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.convencoes.obter(usuario.escritorioId, usuario.usuarioId, id);
  }

  @Post()
  @SEM_CACHE()
  criar(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Body() dto: CriarConvencaoDto,
  ) {
    return this.convencoes.criar(usuario.escritorioId, usuario.usuarioId, dto);
  }

  @Put(':id')
  @SEM_CACHE()
  atualizar(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AtualizarConvencaoDto,
  ) {
    return this.convencoes.atualizar(
      usuario.escritorioId,
      usuario.usuarioId,
      id,
      dto,
    );
  }
}
