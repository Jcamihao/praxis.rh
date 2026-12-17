import {
  Controller,
  Header,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import { UsuarioAtual, type UsuarioAutenticado } from '../auth/jwt-auth.guard';
import { Papeis } from '../auth/papeis';
import { ConviteReenvioService } from './convite-reenvio.service';

@Papeis('ADMIN')
@Controller('convites')
export class ConviteReenvioController {
  constructor(private readonly reenvio: ConviteReenvioService) {}

  @Post(':usuarioId/reenviar')
  @HttpCode(HttpStatus.ACCEPTED)
  @Header('Cache-Control', 'no-store')
  reenviar(
    @UsuarioAtual() ator: UsuarioAutenticado,
    @Param('usuarioId', ParseUUIDPipe) usuarioId: string,
  ): Promise<{ estado: string }> {
    return this.reenvio.reenviar(ator.escritorioId, ator.usuarioId, usuarioId);
  }
}
