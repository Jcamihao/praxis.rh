import {
  applyDecorators,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  SetMetadata,
  UseGuards,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { UsuarioAutenticado } from '../auth/jwt-auth.guard';
import { TenantPrismaService } from '../prisma/tenant-prisma.service';
import { Modulo, ModulosService } from './modulos.service';

const REQUER_MODULO = 'requerModulo';

// Trava por requisicao: consulta o banco sob o escritorio do USUARIO AUTENTICADO (nunca de
// parametro da rota). Roda DEPOIS do JwtAuthGuard global (uso com @UseGuards na rota).
// Modulo ausente ou inativo = 403. Sem usuario no request = 403 tambem (ordem errada, nega).
@Injectable()
export class ModuloGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly tenant: TenantPrismaService,
    private readonly modulos: ModulosService,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const modulo = this.reflector.getAllAndOverride<Modulo | undefined>(
      REQUER_MODULO,
      [ctx.getHandler(), ctx.getClass()],
    );
    if (!modulo) return true;
    const { user } = ctx
      .switchToHttp()
      .getRequest<{ user?: UsuarioAutenticado }>();
    if (!user) throw this.recusa();
    const ligado = await this.tenant.run(
      user.escritorioId,
      (tx) => this.modulos.estaAtivo(tx, user.escritorioId, modulo),
      { usuarioId: user.usuarioId },
    );
    if (!ligado) throw this.recusa();
    return true;
  }

  private recusa() {
    return new ForbiddenException({
      statusCode: 403,
      message: 'Modulo nao contratado',
    });
  }
}

// @RequerModulo('ADMISSAO') na rota ou no controller. Ja aplica o ModuloGuard: quem marca o modulo
// nao precisa lembrar do @UseGuards (esquecer = rota aberta sem aviso).
export const RequerModulo = (modulo: Modulo) =>
  applyDecorators(SetMetadata(REQUER_MODULO, modulo), UseGuards(ModuloGuard));
