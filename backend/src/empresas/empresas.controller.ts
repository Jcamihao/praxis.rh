import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { UsuarioAtual, type UsuarioAutenticado } from '../auth/jwt-auth.guard';
import { Papeis } from '../auth/papeis';
import { ModelosService } from '../modelos/modelos.service';
import { RequerModulo } from '../modulos/requer-modulo';
import { CriarEmpresaDto, ListarEmpresasDto, SubstituirModeloDto } from './dto';
import { EmpresasService } from './empresas.service';
import { PerfilContabilDto } from './perfil-contabil.dto';
import { PerfilContabilService } from './perfil-contabil.service';

@RequerModulo('ADMISSAO')
@Papeis('ADMIN', 'ANALISTA')
@Controller('empresas')
export class EmpresasController {
  constructor(
    private readonly empresas: EmpresasService,
    private readonly modelos: ModelosService,
    private readonly perfilContabil: PerfilContabilService,
  ) {}

  @Papeis('ADMIN')
  @Post()
  criar(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Body() dto: CriarEmpresaDto,
  ) {
    return this.empresas.criar(usuario.escritorioId, usuario.usuarioId, dto);
  }

  @Get()
  listar(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Query() consulta: ListarEmpresasDto,
  ) {
    return this.empresas.listar(usuario.escritorioId, consulta);
  }

  @Get(':id')
  obter(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.empresas.obter(usuario.escritorioId, id);
  }

  @Get(':id/modelo')
  obterModelo(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.modelos.obter(usuario.escritorioId, id);
  }

  @Papeis('ADMIN')
  @Put(':id/perfil-contabil')
  atualizarPerfilContabil(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: PerfilContabilDto,
  ) {
    return this.perfilContabil.atualizar(
      usuario.escritorioId,
      usuario.usuarioId,
      id,
      dto,
    );
  }

  @Papeis('ADMIN')
  @Put(':id/modelo')
  substituirModelo(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SubstituirModeloDto,
  ) {
    return this.modelos.substituir(
      usuario.escritorioId,
      usuario.usuarioId,
      id,
      dto.itens,
    );
  }
}
