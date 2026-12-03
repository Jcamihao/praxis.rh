import { timingSafeEqual } from 'node:crypto';
import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  SetMetadata,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { origensPermitidas } from '../comum/origens';
import {
  COOKIE_ACESSO,
  COOKIE_CSRF,
  FORMATO_TOKEN,
  HEADER_CSRF,
  lerCookie,
} from './cookies';

type Req = {
  method: string;
  headers: Record<string, string | string[] | undefined>;
};

// Rotas que criam ou renovam sessao (login e renovar): ainda nao ha CSRF para comparar, so a
// checagem de Origin.
const ORIGEM_APENAS = 'origemApenas';
export const OrigemApenas = () => SetMetadata(ORIGEM_APENAS, true);

// Rota publica do candidato: nao usa cookie para autenticar, entao nao ha CSRF a conferir (contrato, decisao 8).
const SEM_CSRF = 'semCsrf';
export const SemCsrf = () => SetMetadata(SEM_CSRF, true);

const SEGUROS = new Set(['GET', 'HEAD', 'OPTIONS']);
// Corpo FIXO: nunca diz qual checagem falhou.
const recusa = () => new ForbiddenException('Requisicao recusada');
const um = (v: string | string[] | undefined) =>
  Array.isArray(v) ? undefined : v;

// Guard GLOBAL, roda ANTES do JwtAuthGuard (uma requisicao forjada nao gasta banco). Metodo seguro
// passa. Rota @OrigemApenas: so Origin. Requisicao com cookie de acesso (credencial ambiente):
// Origin permitida E header x-csrf-token igual ao cookie CSRF. Sem cookie de acesso, o JwtAuthGuard
// responde 401.
@Injectable()
export class CsrfGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(ctx: ExecutionContext): boolean {
    const req = ctx.switchToHttp().getRequest<Req>();
    if (SEGUROS.has(req.method.toUpperCase())) return true;
    const semCsrf = this.reflector.getAllAndOverride<boolean>(SEM_CSRF, [
      ctx.getHandler(),
      ctx.getClass(),
    ]);
    if (semCsrf) return true;
    const origemApenas = this.reflector.getAllAndOverride<boolean>(
      ORIGEM_APENAS,
      [ctx.getHandler(), ctx.getClass()],
    );
    if (origemApenas) {
      this.exigirOrigem(req);
      return true;
    }
    const cookies = um(req.headers.cookie);
    if (!lerCookie(cookies, COOKIE_ACESSO)) return true;

    this.exigirOrigem(req);
    const cookie = lerCookie(cookies, COOKIE_CSRF);
    const cabecalho = um(req.headers[HEADER_CSRF]);
    if (
      !cookie ||
      !cabecalho ||
      !FORMATO_TOKEN.test(cookie) ||
      !FORMATO_TOKEN.test(cabecalho) ||
      !timingSafeEqual(Buffer.from(cookie), Buffer.from(cabecalho))
    ) {
      throw recusa();
    }
    return true;
  }

  // Origin exata contra a lista. Sem Origin, ou Origin fora da lista, = recusa.
  private exigirOrigem(req: Req) {
    const origem = um(req.headers.origin);
    if (origem === undefined || !origensPermitidas().includes(origem)) {
      throw recusa();
    }
  }
}
