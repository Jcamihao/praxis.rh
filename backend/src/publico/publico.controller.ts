import {
  Body,
  Controller,
  Get,
  Headers,
  Param,
  Put,
  Req,
  UploadedFile,
  UseFilters,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Request } from 'express';
import { SemCsrf } from '../auth/csrf.guard';
import { Publica } from '../auth/jwt-auth.guard';
import { TAMANHO_MAXIMO_ARQUIVO } from '../documentos/tipo-arquivo';
import { ipDaRequisicao } from '../limite-tentativas/limite-tentativas.guard';
import { AdmissaoPublicaService } from './admissao-publica.service';
import { DadosCandidatoDto, DadosFolhaCandidatoDto } from './dto';
import { CABECALHO_TOKEN } from './cabecalhos';
import { LimiteExcedidoFilter } from '../comum/limite-excedido';
import { TriagemUploadGuard } from './triagem-upload.guard';

// Sem cookie: Publica e SemCsrf. O token vem so no cabecalho.

@Publica()
@SemCsrf()
@UseFilters(LimiteExcedidoFilter)
@Controller('publico/admissao')
export class PublicoController {
  constructor(private readonly admissao: AdmissaoPublicaService) {}

  @Get()
  ler(@Headers(CABECALHO_TOKEN) token: unknown, @Req() req: Request) {
    return this.admissao.ler(token, ipDaRequisicao(req));
  }

  @Put('dados')
  salvarDados(
    @Headers(CABECALHO_TOKEN) token: unknown,
    @Req() req: Request,
    @Body() dados: DadosCandidatoDto,
  ) {
    return this.admissao.salvarDados(token, ipDaRequisicao(req), dados);
  }

  @Put('dados-folha')
  salvarDadosFolha(
    @Headers(CABECALHO_TOKEN) token: unknown,
    @Req() req: Request,
    @Body() dados: DadosFolhaCandidatoDto,
  ) {
    return this.admissao.salvarDadosFolha(token, ipDaRequisicao(req), dados);
  }

  @Put('documentos/:tipo')
  @UseGuards(TriagemUploadGuard)
  @UseInterceptors(
    FileInterceptor('arquivo', {
      limits: { fileSize: TAMANHO_MAXIMO_ARQUIVO, files: 1 },
    }),
  )
  enviarDocumento(
    @Headers(CABECALHO_TOKEN) token: unknown,
    @Req() req: Request,
    @Param('tipo') tipo: string,
    @UploadedFile() arquivo?: { buffer: Buffer },
  ) {
    return this.admissao.enviarDocumento(
      token,
      ipDaRequisicao(req),
      tipo,
      arquivo?.buffer,
    );
  }
}
