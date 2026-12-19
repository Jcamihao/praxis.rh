import {
  CanActivate,
  ExecutionContext,
  Injectable,
  SetMetadata,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Papel } from '@prisma/client';
import type { UsuarioAutenticado } from './jwt-auth.guard';
import {
  CHAVE_PAPEIS,
  CHAVE_QUALQUER_AUTENTICADO,
  modoDeAcesso,
} from './modo-de-acesso';

export { CHAVE_PAPEIS, CHAVE_QUALQUER_AUTENTICADO };

// @Papeis('ADMIN') na classe ou no metodo (o alvo mais proximo vence: o metodo decide sozinho se tiver qualquer anotacao). Rota sem anotacao = NEGA (padrao negar).
export const Papeis = (...papeis: Papel[]) => SetMetadata(CHAVE_PAPEIS, papeis);

// Rota para qualquer usuario logado, independente do papel (ex.: sair, eu).
export const QualquerAutenticado = () =>
  SetMetadata(CHAVE_QUALQUER_AUTENTICADO, true);

// Guard GLOBAL registrado DEPOIS do JwtAuthGuard (sem token = 401 antes de chegar aqui).
// `false` = o Nest responde 403 generico, sem dizer qual papel faltou.
@Injectable()
export class PapeisGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(ctx: ExecutionContext): boolean {
    const modo = modoDeAcesso(this.reflector, ctx);
    if (modo.tipo === 'PUBLICA') return true;
    const { user } = ctx
      .switchToHttp()
      .getRequest<{ user?: UsuarioAutenticado }>();
    if (modo.tipo === 'QUALQUER_AUTENTICADO') return !!user;
    if (modo.tipo === 'PAPEIS') {
      return !!user && modo.papeis.includes(user.papel);
    }
    return false;
  }
}
