import {
  CanActivate,
  ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
} from '@nestjs/common';
import { normalizeIp } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { normalizarEmail } from '../comum/validacao';

// Limite de FALHAS de login (credencial errada, e-mail inexistente ou usuario inativo, sempre juntos).
// 5 falhas por e-mail em 15 min e 20 por IP em 15 min. A tentativa seguinte a passar do limite
// responde 429 com Retry-After (segundos). Janela fixa, contada a partir da primeira falha.
// Em memoria: vale para 1 instancia do backend. IP real atras de proxy: configurar o trust proxy.
export const JANELA_MS = 15 * 60 * 1000;
export const MAX_FALHAS_EMAIL = 5;
export const MAX_FALHAS_IP = 20;
const PREFIXO_IPV6 = 64;

// IP do cliente agrupado por /64 no IPv6 (um cliente costuma ter o bloco inteiro).
export const ipDaRequisicao = (req: Pick<Request, 'ip'>): string =>
  normalizeIp(req.ip ?? '', PREFIXO_IPV6);

// E-mail do corpo CRU (o guard roda antes do ValidationPipe): texto ou vazio.
const emailDoCorpo = (corpo: unknown): string => {
  const email = (corpo as { email?: unknown } | undefined)?.email;
  return typeof email === 'string' ? email : '';
};

export const chaveEmail = (email: string) => `email:${normalizarEmail(email)}`;
export const chaveIp = (ip: string) => `ip:${ip}`;

@Injectable()
export class LimiteTentativasService {
  private readonly falhas = new Map<string, { n: number; expiraEm: number }>();

  // Segundos ate liberar, se a chave ja passou do maximo; 0 se ainda cabe.
  restante(chave: string, max: number): number {
    const c = this.vigente(chave);
    if (!c || c.n < max) return 0;
    return Math.max(1, Math.ceil((c.expiraEm - Date.now()) / 1000));
  }

  registrarFalha(chaves: string[], janelaMs = JANELA_MS): void {
    const agora = Date.now();
    for (const chave of chaves) {
      const c = this.vigente(chave);
      if (c) c.n++;
      else this.falhas.set(chave, { n: 1, expiraEm: agora + janelaMs });
    }
  }

  private vigente(chave: string) {
    const c = this.falhas.get(chave);
    if (c && c.expiraEm <= Date.now()) {
      this.falhas.delete(chave);
      return undefined;
    }
    return c;
  }
}

// Guard de rota do login: roda ANTES do banco e do bcrypt. Nao conta tentativas: so recusa
// quando o e-mail ou o IP ja passou do limite de falhas (quem conta a falha e o AuthService).
@Injectable()
export class LimiteLoginGuard implements CanActivate {
  constructor(private readonly limite: LimiteTentativasService) {}

  canActivate(ctx: ExecutionContext): boolean {
    const req = ctx.switchToHttp().getRequest<Request>();
    const res = ctx.switchToHttp().getResponse<Response>();
    const espera = Math.max(
      this.limite.restante(chaveIp(ipDaRequisicao(req)), MAX_FALHAS_IP),
      this.limite.restante(
        chaveEmail(emailDoCorpo(req.body)),
        MAX_FALHAS_EMAIL,
      ),
    );
    if (espera > 0) {
      res.setHeader('Retry-After', String(espera));
      throw new HttpException(
        { statusCode: 429, message: 'Muitas tentativas. Tente mais tarde.' },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    return true;
  }
}
