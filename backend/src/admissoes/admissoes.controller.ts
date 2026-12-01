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
import { RequerModulo } from '../modulos/requer-modulo';
import { AdmissoesService } from './admissoes.service';
import { CriarAdmissaoDto, ListarAdmissoesDto } from './dto';

// Toda resposta do painel traz dado pessoal ou o token do link: nunca cacheada.
const SEM_CACHE = () => Header('Cache-Control', 'no-store');

@RequerModulo('ADMISSAO')
@Controller('admissoes')
export class AdmissoesController {
  constructor(private readonly admissoes: AdmissoesService) {}

  @Post()
  @SEM_CACHE()
  criar(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Body() dto: CriarAdmissaoDto,
  ) {
    return this.admissoes.criar(usuario.escritorioId, usuario.usuarioId, dto);
  }

  @Post(':id/link')
  @SEM_CACHE()
  novoLink(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.admissoes.novoLink(usuario.escritorioId, usuario.usuarioId, id);
  }

  @Get()
  @SEM_CACHE()
  listar(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Query() consulta: ListarAdmissoesDto,
  ) {
    return this.admissoes.listar(usuario.escritorioId, consulta);
  }

  @Get(':id')
  @SEM_CACHE()
  obter(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.admissoes.obter(usuario.escritorioId, id);
  }
}
