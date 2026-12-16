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
import { EstimativaReflexoService } from './estimativa-reflexo.service';

// A rota mora na Folha (e nao no modulo Ferias): FeriasModule -> FolhaModule -> PessoasModule -> FeriasModule seria ciclo.
@Papeis('ADMIN', 'ANALISTA')
@Controller('ausencias')
export class EstimativaReflexoController {
  constructor(private readonly estimativa: EstimativaReflexoService) {}

  @Post('pedidos/:id/estimativa-reflexo')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  estimar(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.estimativa.estimar(usuario.escritorioId, usuario.usuarioId, id);
  }
}
