import {
  Body,
  Controller,
  Header,
  Param,
  ParseUUIDPipe,
  Patch,
} from '@nestjs/common';
import { UsuarioAtual, type UsuarioAutenticado } from '../auth/jwt-auth.guard';
import { RequerModulo } from '../modulos/requer-modulo';
import { AtualizarVinculoDto } from './dto';
import { VinculosService } from './vinculos.service';

const SEM_CACHE = () => Header('Cache-Control', 'no-store');

@RequerModulo('PESSOAS')
@Controller('vinculos')
export class VinculosController {
  constructor(private readonly vinculos: VinculosService) {}

  @Patch(':id')
  @SEM_CACHE()
  atualizar(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AtualizarVinculoDto,
  ) {
    return this.vinculos.atualizar(
      usuario.escritorioId,
      usuario.usuarioId,
      id,
      dto,
    );
  }
}
