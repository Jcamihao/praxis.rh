import {
  CanActivate,
  createParamDecorator,
  ExecutionContext,
  Injectable,
  SetMetadata,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { isUUID } from 'class-validator';
import { TenantPrismaService } from '../prisma/tenant-prisma.service';

// Nome do cookie de acesso (JWT de 15 min). Nunca vai no corpo da resposta.
export const COOKIE_ACESSO = 'praxis_rh_acesso';

export type UsuarioAutenticado = {
  usuarioId: string;
  escritorioId: string;
  papel: 'ADMIN' | 'ANALISTA';
  // Null ate a Tarefa 7 (sessao com refresh). Depois, o id da linha de Sessao.
  sessaoId: string | null;
};

type Req = {
  headers: { cookie?: string };
  user?: UsuarioAutenticado;
};

// Guard GLOBAL (APP_GUARD): toda rota exige JWT, salvo as marcadas com @Publica().
const PUBLICA = 'publica';
export const Publica = () => SetMetadata(PUBLICA, true);

export const UsuarioAtual = createParamDecorator(
  (_: unknown, ctx: ExecutionContext) =>
    ctx.switchToHttp().getRequest<Req>().user,
);

// Cookie por nome. Repetido: vale o primeiro. Valor mal codificado = ausente.
export function lerCookie(
  cabecalho: string | undefined,
  nome: string,
): string | undefined {
  for (const parte of (cabecalho ?? '').split(';')) {
    const i = parte.indexOf('=');
    if (i < 0 || parte.slice(0, i).trim() !== nome) continue;
    try {
      return decodeURIComponent(parte.slice(i + 1).trim()) || undefined;
    } catch {
      return undefined;
    }
  }
  return undefined;
}

type Payload = { sub?: unknown; escritorioId?: unknown };

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwt: JwtService,
    private readonly tenant: TenantPrismaService,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const publica = this.reflector.getAllAndOverride<boolean>(PUBLICA, [
      ctx.getHandler(),
      ctx.getClass(),
    ]);
    if (publica) return true;
    const req = ctx.switchToHttp().getRequest<Req>();
    const token = lerCookie(req.headers.cookie, COOKIE_ACESSO);
    if (!token) throw new UnauthorizedException();
    // Assinatura, algoritmo (HS256, de opcoesJwt) e expiracao. Qualquer erro = 401, sem banco.
    const p = await this.jwt.verifyAsync<Payload>(token).catch(() => null);
    if (!p || !isUUID(p.sub) || !isUUID(p.escritorioId)) {
      throw new UnauthorizedException();
    }
    const { sub: usuarioId, escritorioId } = p as {
      sub: string;
      escritorioId: string;
    };
    // A cada requisicao: usuario e escritorio frescos do banco, sob o escritorio do token.
    const usuario = await this.tenant.run(
      escritorioId,
      (tx) =>
        tx.usuario.findFirst({
          where: { id: usuarioId, escritorioId },
          select: { id: true, escritorioId: true, papel: true, ativo: true },
        }),
      { usuarioId },
    );
    // Desativado, sumido ou de outro escritorio = mesmo 401.
    if (!usuario || !usuario.ativo || usuario.escritorioId !== escritorioId) {
      throw new UnauthorizedException();
    }
    req.user = {
      usuarioId: usuario.id,
      escritorioId: usuario.escritorioId,
      papel: usuario.papel,
      sessaoId: null,
    };
    return true;
  }
}
