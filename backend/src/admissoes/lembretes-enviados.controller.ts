import { Controller, Get, Header, Query } from '@nestjs/common';
import { UsuarioAtual, type UsuarioAutenticado } from '../auth/jwt-auth.guard';
import { Papeis } from '../auth/papeis';
import { PaginacaoDto } from '../comum/paginacao';
import { RequerModulo } from '../modulos/requer-modulo';
import { LembretesEnviadosService } from './lembretes-enviados.service';

@RequerModulo('ADMISSAO')
@Papeis('ADMIN')
@Controller('lembretes-enviados')
export class LembretesEnviadosController {
  constructor(private readonly historico: LembretesEnviadosService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  listar(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Query() consulta: PaginacaoDto,
  ) {
    return this.historico.listar(usuario.escritorioId, consulta);
  }
}
