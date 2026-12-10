import {
  Body,
  Controller,
  Header,
  HttpCode,
  HttpStatus,
  Post,
  UseFilters,
} from '@nestjs/common';
import { UsuarioAtual, type UsuarioAutenticado } from '../auth/jwt-auth.guard';
import { Papeis } from '../auth/papeis';
import { LimiteExcedidoFilter } from '../comum/limite-excedido';
import { RequerModulo } from '../modulos/requer-modulo';
import { ExportacaoFolhaService } from './exportacao-folha.service';
import { ExportarFolhaDto } from './exportacao-folha-dto';
import type { ArquivosExportacao } from './regras/exportacao-canonica';

// Arquivo com valores de pagamento por id: sem cache, e o limite do usuario vale aqui tambem.
@RequerModulo('FOLHA')
@Papeis('ADMIN', 'ANALISTA')
@Controller('folha')
export class ExportacaoFolhaController {
  constructor(private readonly exportacao: ExportacaoFolhaService) {}

  @Post('exportacao')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  @UseFilters(LimiteExcedidoFilter)
  exportar(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Body() dto: ExportarFolhaDto,
  ): Promise<ArquivosExportacao> {
    return this.exportacao.exportar(
      { escritorioId: usuario.escritorioId, usuarioId: usuario.usuarioId },
      dto,
    );
  }
}
