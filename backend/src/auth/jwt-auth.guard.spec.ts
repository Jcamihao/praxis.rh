import { randomUUID } from 'node:crypto';
import { ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { COOKIE_ACESSO, JwtAuthGuard } from './jwt-auth.guard';
import { opcoesJwt } from './jwt.config';

const SEGREDO = 'segredo-jwt-de-teste-unitario-Xk9Lm2Qp7Rt4Vw8Z';
const env = {
  PRAXIS_RH_JWT_SECRET: SEGREDO,
  PRAXIS_RH_PERMITE_SEGREDO_DE_TESTE: '1',
};

const USUARIO = randomUUID();
const ESCRITORIO = randomUUID();
const OUTRO_ESCRITORIO = randomUUID();

// Linha de Usuario como o banco devolveria (campos que o guard le).
type Linha = {
  id: string;
  escritorioId: string;
  papel: 'ADMIN' | 'ANALISTA';
  ativo: boolean;
};

function montar(linha: Linha | null, cookie?: string, publica = false) {
  const findFirst = jest.fn().mockResolvedValue(linha);
  const tx = { usuario: { findFirst } };
  const tenant = {
    run: jest.fn((_esc: string, fn: (t: typeof tx) => unknown) => fn(tx)),
  };
  const req: { headers: { cookie?: string }; user?: unknown } = {
    headers: cookie === undefined ? {} : { cookie },
  };
  const reflector = new Reflector();
  jest
    .spyOn(reflector, 'getAllAndOverride')
    .mockImplementation((chave: unknown) =>
      chave === 'publica' ? publica : undefined,
    );
  const ctx = {
    getHandler: () => undefined,
    getClass: () => undefined,
    switchToHttp: () => ({ getRequest: () => req, getResponse: () => ({}) }),
  } as unknown as ExecutionContext;
  const guard = new JwtAuthGuard(
    reflector,
    new JwtService(opcoesJwt(env)),
    tenant as never,
  );
  return { guard, ctx, req, tenant, findFirst };
}

function tokenDe(payload: object) {
  return new JwtService(opcoesJwt(env)).sign(payload, { expiresIn: 900 });
}

const valido = (over: Partial<Linha> = {}): Linha => ({
  id: USUARIO,
  escritorioId: ESCRITORIO,
  papel: 'ANALISTA',
  ativo: true,
  ...over,
});

const cookieCom = (t: string) => `${COOKIE_ACESSO}=${t}`;

describe('JwtAuthGuard', () => {
  it('rota marcada com @Publica passa sem cookie', async () => {
    const { guard, ctx } = montar(null, undefined, true);
    await expect(guard.canActivate(ctx)).resolves.toBe(true);
  });

  it('sem cookie: 401 sem consultar o banco', async () => {
    const { guard, ctx, findFirst } = montar(valido());
    await expect(guard.canActivate(ctx)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
    expect(findFirst).not.toHaveBeenCalled();
  });

  it('token com assinatura invalida: 401 sem consultar o banco', async () => {
    const { guard, ctx, findFirst } = montar(
      valido(),
      cookieCom('abc.def.ghi'),
    );
    await expect(guard.canActivate(ctx)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
    expect(findFirst).not.toHaveBeenCalled();
  });

  it('token sem escritorioId valido: 401', async () => {
    const t = tokenDe({ sub: USUARIO, escritorioId: 'nao-e-uuid' });
    const { guard, ctx } = montar(valido(), cookieCom(t));
    await expect(guard.canActivate(ctx)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('usuario inexistente no banco: 401', async () => {
    const t = tokenDe({ sub: USUARIO, escritorioId: ESCRITORIO });
    const { guard, ctx } = montar(null, cookieCom(t));
    await expect(guard.canActivate(ctx)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('usuario desativado (ativo false) com token valido: 401', async () => {
    const t = tokenDe({ sub: USUARIO, escritorioId: ESCRITORIO });
    const { guard, ctx } = montar(valido({ ativo: false }), cookieCom(t));
    await expect(guard.canActivate(ctx)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('escritorioId do token diferente do banco: 401 (checagem explicita, nao so RLS)', async () => {
    const t = tokenDe({ sub: USUARIO, escritorioId: ESCRITORIO });
    const { guard, ctx } = montar(
      valido({ escritorioId: OUTRO_ESCRITORIO }),
      cookieCom(t),
    );
    await expect(guard.canActivate(ctx)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('consulta o banco sob o escritorio do token, a cada requisicao', async () => {
    const t = tokenDe({ sub: USUARIO, escritorioId: ESCRITORIO });
    const { guard, ctx, tenant } = montar(valido(), cookieCom(t));
    await guard.canActivate(ctx);
    expect(tenant.run).toHaveBeenCalledWith(ESCRITORIO, expect.any(Function), {
      usuarioId: USUARIO,
    });
  });

  it('a consulta filtra por id E escritorioId do token (alem do RLS)', async () => {
    const t = tokenDe({ sub: USUARIO, escritorioId: ESCRITORIO });
    const { guard, ctx, findFirst } = montar(valido(), cookieCom(t));
    await guard.canActivate(ctx);
    expect(findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: USUARIO, escritorioId: ESCRITORIO },
      }),
    );
  });

  it('token valido e usuario ativo: grava req.user com sessaoId null', async () => {
    const t = tokenDe({ sub: USUARIO, escritorioId: ESCRITORIO });
    const { guard, ctx, req } = montar(
      valido({ papel: 'ADMIN' }),
      cookieCom(t),
    );
    await expect(guard.canActivate(ctx)).resolves.toBe(true);
    expect(req.user).toEqual({
      usuarioId: USUARIO,
      escritorioId: ESCRITORIO,
      papel: 'ADMIN',
      sessaoId: null,
    });
  });
});
