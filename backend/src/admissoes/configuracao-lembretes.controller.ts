import { Body, Controller, Get, Header, Put } from '@nestjs/common';
import { UsuarioAtual, type UsuarioAutenticado } from '../auth/jwt-auth.guard';
import { Papeis } from '../auth/papeis';
import { RequerModulo } from '../modulos/requer-modulo';
import { ConfiguracaoLembretesDto } from './configuracao-lembretes.dto';
import { ConfiguracaoLembretesService } from './configuracao-lembretes.service';

@RequerModulo('ADMISSAO')
@Papeis('ADMIN')
@Controller('configuracao-lembretes')
export class ConfiguracaoLembretesController {
  constructor(private readonly config: ConfiguracaoLembretesService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  obter(@UsuarioAtual() usuario: UsuarioAutenticado) {
    return this.config.obter(usuario.escritorioId);
  }

  @Put()
  @Header('Cache-Control', 'no-store')
  salvar(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Body() dto: ConfiguracaoLembretesDto,
  ) {
    return this.config.salvar(usuario.escritorioId, usuario.usuarioId, dto);
  }
}
