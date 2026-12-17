import {
  Body,
  Controller,
  Get,
  Header,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
} from '@nestjs/common';
import { UsuarioAtual, type UsuarioAutenticado } from '../auth/jwt-auth.guard';
import { Papeis } from '../auth/papeis';
import { AlterarUsuarioDto, CriarUsuarioDto } from './dto';
import { UsuariosService } from './usuarios.service';

@Papeis('ADMIN')
@Controller('usuarios')
export class UsuariosController {
  constructor(private readonly usuarios: UsuariosService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  listar(@UsuarioAtual() ator: UsuarioAutenticado) {
    return this.usuarios.listar(ator.escritorioId);
  }

  @Post()
  @Header('Cache-Control', 'no-store')
  criar(
    @UsuarioAtual() ator: UsuarioAutenticado,
    @Body() dto: CriarUsuarioDto,
  ) {
    return this.usuarios.criar(ator.escritorioId, ator.usuarioId, dto);
  }

  @Patch(':id')
  @Header('Cache-Control', 'no-store')
  alterar(
    @UsuarioAtual() ator: UsuarioAutenticado,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AlterarUsuarioDto,
  ) {
    return this.usuarios.alterar(ator.escritorioId, ator.usuarioId, id, dto);
  }
}
