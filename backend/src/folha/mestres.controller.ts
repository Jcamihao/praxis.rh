import {
  Body,
  Controller,
  Get,
  Header,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
} from '@nestjs/common';
import { UsuarioAtual, type UsuarioAutenticado } from '../auth/jwt-auth.guard';
import { Papeis } from '../auth/papeis';
import { RequerModulo } from '../modulos/requer-modulo';
import { GerarMestreDto, GravarMestreDto } from './mestre-dto';
import { MestresService } from './mestres.service';

// Mestre de folha por vinculo. Dado salarial cifrado e nao cacheavel; modulo desligado = 403.
const SEM_CACHE = () => Header('Cache-Control', 'no-store');

@RequerModulo('FOLHA')
@Papeis('ADMIN', 'ANALISTA')
@Controller('folha/mestres')
export class MestresController {
  constructor(private readonly mestres: MestresService) {}

  @Post()
  @SEM_CACHE()
  gerar(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Body() dto: GerarMestreDto,
  ) {
    return this.mestres.gerar(usuario.escritorioId, usuario.usuarioId, dto);
  }

  @Get(':vinculoId')
  @SEM_CACHE()
  obter(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Param('vinculoId', ParseUUIDPipe) vinculoId: string,
  ) {
    return this.mestres.obter(
      usuario.escritorioId,
      usuario.usuarioId,
      vinculoId,
    );
  }

  @Put(':vinculoId')
  @SEM_CACHE()
  gravar(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Param('vinculoId', ParseUUIDPipe) vinculoId: string,
    @Body() dto: GravarMestreDto,
  ) {
    return this.mestres.gravar(
      usuario.escritorioId,
      usuario.usuarioId,
      vinculoId,
      dto,
    );
  }
}
