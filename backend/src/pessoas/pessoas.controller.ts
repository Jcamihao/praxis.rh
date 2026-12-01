import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { UsuarioAtual, type UsuarioAutenticado } from '../auth/jwt-auth.guard';
import { RequerModulo } from '../modulos/requer-modulo';
import { BuscarPessoaDto, CriarPessoaDto } from './dto';
import { PessoasService } from './pessoas.service';

@RequerModulo('PESSOAS')
@Controller('pessoas')
export class PessoasController {
  constructor(private readonly pessoas: PessoasService) {}

  @Post()
  criar(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Body() dto: CriarPessoaDto,
  ) {
    return this.pessoas.criar(
      usuario.escritorioId,
      usuario.usuarioId,
      dto.nome,
    );
  }

  @Post('buscar')
  @HttpCode(200)
  buscar(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Body() dto: BuscarPessoaDto,
  ) {
    return this.pessoas.buscar(usuario.escritorioId, dto.termo);
  }
}
