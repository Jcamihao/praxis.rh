import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
  ServiceUnavailableException,
  UseInterceptors,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { finalize } from 'rxjs';
import { ipDaRequisicao } from '../limite-tentativas/limite-tentativas.guard';

// Teto de rotas com bcrypt EM ANDAMENTO. O bcrypt roda no threadpool do libuv (4 threads): sem teto,
// uma rajada enfileira hashes e tudo que usa o threadpool espera. Acima do teto = 503 na hora.
// Alem do total, no maximo 2 por IP (/64 no IPv6). Contador em memoria: 1 instancia.
export const TETO_HASH = 8;
export const TETO_HASH_POR_IP = 2;

@Injectable()
export class TetoHashService {
  private emUso = 0;
  private readonly porIp = new Map<string, number>();

  // true = vaga ocupada; false = sem vaga (total cheio ou IP com 2 vagas).
  entrar(ip: string): boolean {
    const doIp = this.porIp.get(ip) ?? 0;
    if (this.emUso >= TETO_HASH || doIp >= TETO_HASH_POR_IP) return false;
    this.emUso++;
    this.porIp.set(ip, doIp + 1);
    return true;
  }

  sair(ip: string): void {
    this.emUso--;
    const resta = (this.porIp.get(ip) ?? 1) - 1;
    if (resta > 0) this.porIp.set(ip, resta);
    else this.porIp.delete(ip);
  }
}

@Injectable()
export class TetoHashInterceptor implements NestInterceptor {
  constructor(private readonly teto: TetoHashService) {}

  intercept(ctx: ExecutionContext, next: CallHandler) {
    const req = ctx.switchToHttp().getRequest<Request>();
    const res = ctx.switchToHttp().getResponse<Response>();
    const ip = ipDaRequisicao(req);
    if (!this.teto.entrar(ip)) {
      res.header('Retry-After', '1');
      throw new ServiceUnavailableException({
        statusCode: 503,
        message: 'Servico indisponivel',
      });
    }
    // finalize: libera no sucesso, no erro e quando o cliente desiste.
    return next.handle().pipe(finalize(() => this.teto.sair(ip)));
  }
}

export const TetoHash = () => UseInterceptors(TetoHashInterceptor);
