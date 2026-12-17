import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  UseFilters,
} from '@nestjs/common';
import type { Request } from 'express';
import { SemCsrf } from '../auth/csrf.guard';
import { Publica } from '../auth/jwt-auth.guard';
import { LimiteExcedidoFilter } from '../comum/limite-excedido';
import { ipDaRequisicao } from '../limite-tentativas/limite-tentativas.guard';
import { ConviteService } from './convite.service';
import { AceitarConviteDto } from './dto';

// Rota publica (sem cookie). O token vai no corpo; a resposta de sucesso nao tem corpo.
@Publica()
@SemCsrf()
@UseFilters(LimiteExcedidoFilter)
@Controller('publico/convite')
export class ConvitePublicoController {
  constructor(private readonly convite: ConviteService) {}

  @Post('aceitar')
  @HttpCode(HttpStatus.NO_CONTENT)
  aceitar(
    @Body() dados: AceitarConviteDto,
    @Req() req: Request,
  ): Promise<void> {
    return this.convite.aceitar(dados.token, dados.senha, ipDaRequisicao(req));
  }
}
