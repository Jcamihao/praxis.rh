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
import {
  UsuarioAtual,
  type UsuarioAutenticado,
} from '../../auth/jwt-auth.guard';
import { ListarPendenciasDto } from './dto';
import { PendenciasRegraService } from './pendencias-regra.service';
import type { EstadoPendencia } from './tipos';
import { Papeis } from '../../auth/papeis';

const SEM_CACHE = () => Header('Cache-Control', 'no-store');

// Sugestoes da caixa de lembretes. Rota propria (nao cai em ':id' de /lembretes).
// Papeis: ADMIN e ANALISTA (qualquer autenticado do escritorio, como o resto de /lembretes).
@Papeis('ADMIN', 'ANALISTA')
@Controller('lembretes/sugeridos')
export class PendenciasRegraController {
  constructor(private readonly pendencias: PendenciasRegraService) {}

  @Get()
  @SEM_CACHE()
  listar(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Query() consulta: ListarPendenciasDto,
  ) {
    const estado: EstadoPendencia = consulta.estado ?? 'SUGERIDA';
    return this.pendencias.listar(usuario.escritorioId, estado);
  }

  @Post(':id/aceitar')
  @HttpCode(HttpStatus.OK)
  @SEM_CACHE()
  aceitar(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.pendencias.aceitar(
      { escritorioId: usuario.escritorioId, usuarioId: usuario.usuarioId },
      id,
    );
  }

  @Post(':id/dispensar')
  @HttpCode(HttpStatus.OK)
  @SEM_CACHE()
  dispensar(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.pendencias.dispensar(
      { escritorioId: usuario.escritorioId, usuarioId: usuario.usuarioId },
      id,
    );
  }
}
