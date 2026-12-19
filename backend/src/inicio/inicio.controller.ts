import { Controller, Get, Header } from '@nestjs/common';
import { UsuarioAtual, type UsuarioAutenticado } from '../auth/jwt-auth.guard';
import { RequerModulo } from '../modulos/requer-modulo';
import { InicioService } from './inicio.service';
import { Papeis } from '../auth/papeis';

// Dado pessoal e de saude (motivo de pedido): toda resposta e nao cacheada.
const SEM_CACHE = () => Header('Cache-Control', 'no-store');

@RequerModulo('PESSOAS')
@Papeis('ADMIN', 'ANALISTA')
@Controller('inicio')
export class InicioController {
  constructor(private readonly inicio: InicioService) {}

  @Get()
  @SEM_CACHE()
  obter(@UsuarioAtual() usuario: UsuarioAutenticado) {
    return this.inicio.inicio(
      usuario.escritorioId,
      usuario.usuarioId,
      usuario.papel,
    );
  }
}
