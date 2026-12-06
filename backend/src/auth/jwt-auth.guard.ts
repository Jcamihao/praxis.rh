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
import { COOKIE_ACESSO, lerCookie } from './cookies';

export type UsuarioAutenticado = {
  usuarioId: string;
  escritorioId: string;
  papel: 'ADMIN' | 'ANALISTA';
  // Id da linha de Sessao (claim sessaoId do JWT). Conferido no banco a cada requisicao.
  sessaoId: string;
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

type Payload = { sub?: unknown; escritorioId?: unknown; sessaoId?: unknown };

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
    if (
      !p ||
      !isUUID(p.sub) ||
      !isUUID(p.escritorioId) ||
      !isUUID(p.sessaoId)
    ) {
      throw new UnauthorizedException();
    }
    const usuarioId = p.sub as string;
    const escritorioId = p.escritorioId as string;
    const sessaoId = p.sessaoId as string;
    // A cada requisicao, no banco, sob o escritorio do token: usuario ativo do mesmo escritorio E a
    // sessao DESTE usuario ainda valida (nao revogada e no prazo). Logout ou desativacao valem na hora.
    const ok = await this.tenant.run(
      escritorioId,
      async (tx) => {
        const usuario = await tx.usuario.findFirst({
          where: { id: usuarioId, escritorioId },
          select: { id: true, escritorioId: true, papel: true, ativo: true },
        });
        if (
          !usuario ||
          !usuario.ativo ||
          usuario.escritorioId !== escritorioId
        ) {
          return null;
        }
        const sessao = await tx.sessao.findFirst({
          where: { id: sessaoId, usuarioId, escritorioId },
          select: { revogadaEm: true, expiraEm: true },
        });
        if (!sessao || sessao.revogadaEm || sessao.expiraEm <= new Date()) {
          return null;
        }
        return usuario;
      },
      { usuarioId },
    );
    // Desativado, sumido, de outro escritorio, sessao revogada ou vencida = mesmo 401.
    if (!ok) throw new UnauthorizedException();
    req.user = {
      usuarioId: ok.id,
      escritorioId: ok.escritorioId,
      papel: ok.papel,
      sessaoId,
    };
    return true;
  }
}
