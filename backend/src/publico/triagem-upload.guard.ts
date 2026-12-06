import {
  CanActivate,
  ExecutionContext,
  HttpException,
  Injectable,
  PayloadTooLargeException,
} from '@nestjs/common';
import type { Request } from 'express';
import { TAMANHO_MAXIMO_ARQUIVO } from '../documentos/tipo-arquivo';
import { ipDaRequisicao } from '../limite-tentativas/limite-tentativas.guard';
import { AdmissaoPublicaService } from './admissao-publica.service';
import { CABECALHO_TOKEN } from './cabecalhos';

// Folga do multipart (fronteiras e cabecalhos da parte) sobre os 5 MB do arquivo.
const FOLGA_MULTIPART = 64 * 1024;
const LIMITE_CORPO = TAMANHO_MAXIMO_ARQUIVO + FOLGA_MULTIPART;

// Roda ANTES do multer: sem login, so entra na memoria o corpo de quem passou no limite por IP,
// tem token bem formado e declara Content-Length dentro do teto (corpo sem tamanho = 411).
@Injectable()
export class TriagemUploadGuard implements CanActivate {
  constructor(private readonly admissao: AdmissaoPublicaService) {}

  canActivate(ctx: ExecutionContext): boolean {
    const req = ctx.switchToHttp().getRequest<Request>();
    this.admissao.triar(req.headers[CABECALHO_TOKEN], ipDaRequisicao(req));
    const tamanho = Number(req.headers['content-length']);
    if (!Number.isFinite(tamanho)) {
      throw new HttpException('tamanho do corpo obrigatorio', 411);
    }
    if (tamanho > LIMITE_CORPO) {
      throw new PayloadTooLargeException('arquivo acima de 5 MB');
    }
    return true;
  }
}
