import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { UsuarioAtual, type UsuarioAutenticado } from '../auth/jwt-auth.guard';
import { Papeis } from '../auth/papeis';
import {
  AtualizarLembreteDto,
  CriarLembreteDto,
  ListarLembretesDto,
} from './dto';
import { LembretesService } from './lembretes.service';

// Lembrete tem titulo pessoal: toda resposta e nao cacheada, como no painel de admissoes.
const SEM_CACHE = () => Header('Cache-Control', 'no-store');

// Sem @RequerModulo: lembrete vale para qualquer escritorio. Papel: ADMIN e ANALISTA (so autenticado).
// Declarado antes de ':id' para 'resumo' nao cair no ParseUUIDPipe.
@Papeis('ADMIN', 'ANALISTA')
@Controller('lembretes')
export class LembretesController {
  constructor(private readonly lembretes: LembretesService) {}

  @Post()
  @SEM_CACHE()
  criar(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Body() dto: CriarLembreteDto,
  ) {
    return this.lembretes.criar(usuario.escritorioId, usuario.usuarioId, dto);
  }

  @Get()
  @SEM_CACHE()
  listar(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Query() consulta: ListarLembretesDto,
  ) {
    return this.lembretes.listar(usuario.escritorioId, consulta);
  }

  @Get('resumo')
  @SEM_CACHE()
  resumo(@UsuarioAtual() usuario: UsuarioAutenticado) {
    return this.lembretes.resumo(usuario.escritorioId);
  }

  // Mensageria M3: manda um e-mail por usuario com seus vencidos do dia (ADMIN).
  @Papeis('ADMIN')
  @Post('avisar-vencidos')
  @HttpCode(HttpStatus.OK)
  @SEM_CACHE()
  avisarVencidos(@UsuarioAtual() usuario: UsuarioAutenticado) {
    return this.lembretes.avisarVencidos(
      usuario.escritorioId,
      usuario.usuarioId,
    );
  }

  @Patch(':id')
  @SEM_CACHE()
  atualizar(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AtualizarLembreteDto,
  ) {
    return this.lembretes.atualizar(
      usuario.escritorioId,
      usuario.usuarioId,
      id,
      dto,
    );
  }

  @Post(':id/concluir')
  @HttpCode(HttpStatus.OK)
  @SEM_CACHE()
  concluir(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.lembretes.concluir(usuario.escritorioId, usuario.usuarioId, id);
  }

  @Post(':id/reabrir')
  @HttpCode(HttpStatus.OK)
  @SEM_CACHE()
  reabrir(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.lembretes.reabrir(usuario.escritorioId, usuario.usuarioId, id);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @SEM_CACHE()
  excluir(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.lembretes.excluir(usuario, id);
  }
}
