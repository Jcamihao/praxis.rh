import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import {
  AssinaturaBloqueadaException,
  type CodigoBloqueioAssinatura,
} from '../cobranca/acesso-bloqueado.exception';
import {
  type AcessoDoEscritorio,
  SituacaoAcessoService,
} from '../cobranca/situacao-acesso.service';
import type { UsuarioAutenticado } from './jwt-auth.guard';
import { modoDeAcesso } from './modo-de-acesso';
import { ROTAS_LIVRES_EM_BLOQUEADO } from './rotas-livres-bloqueado';
import { ROTAS_LIVRES_EM_SOMENTE_LEITURA } from './rotas-livres-somente-leitura';

type Req = {
  method: string;
  route?: { path?: string };
  user?: UsuarioAutenticado;
};

const METODOS_DE_LEITURA = new Set(['GET', 'HEAD', 'OPTIONS']);

// Guard GLOBAL (APP_GUARD), depois do JwtAuthGuard: regua de cobranca. BLOQUEADO corta toda rota
// autenticada, menos ROTAS_LIVRES_EM_BLOQUEADO; SOMENTE_LEITURA deixa a leitura e as rotas de
// ROTAS_LIVRES_EM_SOMENTE_LEITURA.
@Injectable()
export class AcessoAssinaturaGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly situacao: SituacaoAcessoService,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    if (modoDeAcesso(this.reflector, ctx).tipo === 'PUBLICA') return true;
    const req = ctx.switchToHttp().getRequest<Req>();
    // Rota nao publica sem usuario: o JwtAuthGuard deveria ter barrado. Falha fechada.
    if (!req.user) throw new UnauthorizedException();
    const acesso = await this.situacao.acessoDo(req.user.escritorioId);
    if (acesso.acesso === 'BLOQUEADO' && !podeNoBloqueado(req)) {
      throw new AssinaturaBloqueadaException(
        codigoDeBloqueio(acesso),
        acesso.urlPagamento,
      );
    }
    if (acesso.acesso === 'SOMENTE_LEITURA' && !podeNaSomenteLeitura(req)) {
      throw new AssinaturaBloqueadaException(
        'ASSINATURA_SOMENTE_LEITURA',
        acesso.urlPagamento,
      );
    }
    return true;
  }
}

function podeNoBloqueado(req: Req): boolean {
  return ROTAS_LIVRES_EM_BLOQUEADO.includes(chaveDaRota(req));
}

function podeNaSomenteLeitura(req: Req): boolean {
  return (
    METODOS_DE_LEITURA.has(req.method) ||
    ROTAS_LIVRES_EM_SOMENTE_LEITURA.includes(chaveDaRota(req))
  );
}

function chaveDaRota(req: Req): string {
  return `${req.method} ${req.route?.path}`;
}

function codigoDeBloqueio(
  acesso: AcessoDoEscritorio,
): CodigoBloqueioAssinatura {
  return acesso.motivo === 'ASSINATURA_CANCELADA'
    ? 'ASSINATURA_CANCELADA'
    : 'ASSINATURA_ATRASADA';
}
