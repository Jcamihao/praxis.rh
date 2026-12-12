import { Controller, Get, Header, Post } from '@nestjs/common';
import { UsuarioAtual, type UsuarioAutenticado } from '../auth/jwt-auth.guard';
import { Papeis } from '../auth/papeis';
import { MensagensService } from './mensagens.service';

// Outbox de e-mail so para ADMIN: lista metadados mascarados, drena a fila e dispara teste.
// Nao existe rota que devolva conteudo (assunto/corpo/destinatario inteiro): nunca.
const SEM_CACHE = () => Header('Cache-Control', 'no-store');

@Papeis('ADMIN')
@Controller('mensagens')
export class MensagensController {
  constructor(private readonly mensagens: MensagensService) {}

  @Get()
  @SEM_CACHE()
  listar(@UsuarioAtual() usuario: UsuarioAutenticado) {
    return this.mensagens.listar(usuario.escritorioId, usuario.usuarioId);
  }

  @Post('reenviar')
  @SEM_CACHE()
  reenviar(@UsuarioAtual() usuario: UsuarioAutenticado) {
    return this.mensagens.drenar(usuario.escritorioId, usuario.usuarioId);
  }

  @Post('teste')
  @SEM_CACHE()
  teste(@UsuarioAtual() usuario: UsuarioAutenticado) {
    return this.mensagens.testarEnvio(usuario.escritorioId, usuario.usuarioId);
  }
}
