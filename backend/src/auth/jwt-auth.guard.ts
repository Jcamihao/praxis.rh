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
import { testeEncerrado } from '../teste/teste-encerrado';
import { TesteEncerradoException } from '../teste/teste-encerrado.exception';
import { COOKIE_ACESSO, lerCookie } from './cookies';
import { modoDeAcesso, PUBLICA } from './modo-de-acesso';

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
export { PUBLICA };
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
    if (modoDeAcesso(this.reflector, ctx).tipo === 'PUBLICA') return true;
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
        const escritorio = await tx.escritorio.findFirst({
          where: { id: escritorioId },
          select: { testeAte: true },
        });
        if (!escritorio) return null;
        return { usuario, testeAte: escritorio.testeAte };
      },
      { usuarioId },
    );
    // Desativado, sumido, de outro escritorio, sessao revogada ou vencida = mesmo 401.
    if (!ok) throw new UnauthorizedException();
    // Teste encerrado: 402 so depois de a identidade estar valida (nao revela o estado a quem nao tem sessao).
    if (testeEncerrado(ok.testeAte, new Date()))
      throw new TesteEncerradoException();
    req.user = {
      usuarioId: ok.usuario.id,
      escritorioId: ok.usuario.escritorioId,
      papel: ok.usuario.papel,
      sessaoId,
    };
    return true;
  }
}
