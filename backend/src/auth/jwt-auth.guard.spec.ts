import { randomUUID } from 'node:crypto';
import { ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { COOKIE_ACESSO } from './cookies';
import { JwtAuthGuard } from './jwt-auth.guard';
import { TesteEncerradoException } from '../teste/teste-encerrado.exception';
import { opcoesJwt } from './jwt.config';

const SEGREDO = 'segredo-jwt-de-teste-unitario-Xk9Lm2Qp7Rt4Vw8Z';
const env = {
  PRAXIS_RH_JWT_SECRET: SEGREDO,
  PRAXIS_RH_PERMITE_SEGREDO_DE_TESTE: '1',
};

const USUARIO = randomUUID();
const ESCRITORIO = randomUUID();
const OUTRO_ESCRITORIO = randomUUID();
const SESSAO = randomUUID();

// Linha de Usuario e de Sessao como o banco devolveria (campos que o guard le).
type Linha = {
  id: string;
  escritorioId: string;
  papel: 'ADMIN' | 'ANALISTA';
  ativo: boolean;
};
type LinhaSessao = { revogadaEm: Date | null; expiraEm: Date };

function montar(
  linha: Linha | null,
  cookie?: string,
  publica = false,
  sessao: LinhaSessao | null = {
    revogadaEm: null,
    expiraEm: new Date(Date.now() + 3600_000),
  },
  testeAte: Date | null = null,
) {
  const findFirst = jest.fn().mockResolvedValue(linha);
  const sessaoFindFirst = jest.fn().mockResolvedValue(sessao);
  const escritorioFindFirst = jest.fn().mockResolvedValue({ testeAte });
  const tx = {
    usuario: { findFirst },
    sessao: { findFirst: sessaoFindFirst },
    escritorio: { findFirst: escritorioFindFirst },
  };
  const tenant = {
    run: jest.fn((_esc: string, fn: (t: typeof tx) => unknown) => fn(tx)),
  };
  const req: { headers: { cookie?: string }; user?: unknown } = {
    headers: cookie === undefined ? {} : { cookie },
  };
  const reflector = new Reflector();
  class Controller {}
  function handler() {
    return undefined;
  }
  if (publica) Reflect.defineMetadata('publica', true, handler);
  const ctx = {
    getHandler: () => handler,
    getClass: () => Controller,
    switchToHttp: () => ({ getRequest: () => req, getResponse: () => ({}) }),
  } as unknown as ExecutionContext;
  const guard = new JwtAuthGuard(
    reflector,
    new JwtService(opcoesJwt(env)),
    tenant as never,
  );
  return {
    guard,
    ctx,
    req,
    tenant,
    findFirst,
    sessaoFindFirst,
    escritorioFindFirst,
  };
}

function tokenDe(payload: object) {
  return new JwtService(opcoesJwt(env)).sign(payload, { expiresIn: 900 });
}

// Token valido com as tres claims que o login emite.
const tokenValido = (over: Record<string, unknown> = {}) =>
  tokenDe({
    sub: USUARIO,
    escritorioId: ESCRITORIO,
    sessaoId: SESSAO,
    ...over,
  });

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
    const t = tokenValido({ escritorioId: 'nao-e-uuid' });
    const { guard, ctx } = montar(valido(), cookieCom(t));
    await expect(guard.canActivate(ctx)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('token sem sessaoId (formato antigo): 401 sem consultar o banco', async () => {
    const t = tokenDe({ sub: USUARIO, escritorioId: ESCRITORIO });
    const { guard, ctx, findFirst } = montar(valido(), cookieCom(t));
    await expect(guard.canActivate(ctx)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
    expect(findFirst).not.toHaveBeenCalled();
  });

  it('usuario inexistente no banco: 401', async () => {
    const { guard, ctx } = montar(null, cookieCom(tokenValido()));
    await expect(guard.canActivate(ctx)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('usuario desativado (ativo false) com token valido: 401', async () => {
    const { guard, ctx } = montar(
      valido({ ativo: false }),
      cookieCom(tokenValido()),
    );
    await expect(guard.canActivate(ctx)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('escritorioId do token diferente do banco: 401 (checagem explicita, nao so RLS)', async () => {
    const { guard, ctx } = montar(
      valido({ escritorioId: OUTRO_ESCRITORIO }),
      cookieCom(tokenValido()),
    );
    await expect(guard.canActivate(ctx)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('sessao inexistente (ou de outro usuario/escritorio, filtrada na consulta): 401', async () => {
    const { guard, ctx } = montar(
      valido(),
      cookieCom(tokenValido()),
      false,
      null,
    );
    await expect(guard.canActivate(ctx)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('sessao revogada (ex.: sair): 401 mesmo com token ainda no prazo', async () => {
    const { guard, ctx } = montar(valido(), cookieCom(tokenValido()), false, {
      revogadaEm: new Date(),
      expiraEm: new Date(Date.now() + 3600_000),
    });
    await expect(guard.canActivate(ctx)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('sessao vencida (expiraEm no passado): 401', async () => {
    const { guard, ctx } = montar(valido(), cookieCom(tokenValido()), false, {
      revogadaEm: null,
      expiraEm: new Date(Date.now() - 1000),
    });
    await expect(guard.canActivate(ctx)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('consulta o banco sob o escritorio do token, a cada requisicao', async () => {
    const { guard, ctx, tenant } = montar(valido(), cookieCom(tokenValido()));
    await guard.canActivate(ctx);
    expect(tenant.run).toHaveBeenCalledWith(ESCRITORIO, expect.any(Function), {
      usuarioId: USUARIO,
    });
  });

  it('a consulta de usuario filtra por id E escritorioId do token (alem do RLS)', async () => {
    const { guard, ctx, findFirst } = montar(
      valido(),
      cookieCom(tokenValido()),
    );
    await guard.canActivate(ctx);
    expect(findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: USUARIO, escritorioId: ESCRITORIO },
      }),
    );
  });

  it('a consulta de sessao filtra por id da sessao, usuario e escritorio (sessao de outro usuario = 401)', async () => {
    const { guard, ctx, sessaoFindFirst } = montar(
      valido(),
      cookieCom(tokenValido()),
    );
    await guard.canActivate(ctx);
    expect(sessaoFindFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: SESSAO, usuarioId: USUARIO, escritorioId: ESCRITORIO },
      }),
    );
  });

  it('token valido, usuario ativo e sessao viva: grava req.user com a sessao do token', async () => {
    const { guard, ctx, req } = montar(
      valido({ papel: 'ADMIN' }),
      cookieCom(tokenValido()),
    );
    await expect(guard.canActivate(ctx)).resolves.toBe(true);
    expect(req.user).toEqual({
      usuarioId: USUARIO,
      escritorioId: ESCRITORIO,
      papel: 'ADMIN',
      sessaoId: SESSAO,
    });
  });
  it('teste encerrado (testeAte no passado) com sessao valida: 402 com codigo TESTE_ENCERRADO', async () => {
    const { guard, ctx, req } = montar(
      valido(),
      cookieCom(tokenValido()),
      false,
      undefined,
      new Date(Date.now() - 1000),
    );
    const erro: unknown = await guard.canActivate(ctx).catch((e: unknown) => e);
    expect(erro).toBeInstanceOf(TesteEncerradoException);
    expect((erro as TesteEncerradoException).getStatus()).toBe(402);
    expect((erro as TesteEncerradoException).getResponse()).toMatchObject({
      statusCode: 402,
      message: 'teste encerrado',
      codigo: 'TESTE_ENCERRADO',
    });
    expect(req.user).toBeUndefined();
  });

  it('teste encerrado com usuario invalido: continua 401 (identidade antes do teste)', async () => {
    const { guard, ctx } = montar(
      null,
      cookieCom(tokenValido()),
      false,
      undefined,
      new Date(Date.now() - 1000),
    );
    await expect(guard.canActivate(ctx)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('teste ainda no prazo (testeAte no futuro) ou sem teste (null): passa', async () => {
    const futuro = montar(
      valido(),
      cookieCom(tokenValido()),
      false,
      undefined,
      new Date(Date.now() + 3600_000),
    );
    await expect(futuro.guard.canActivate(futuro.ctx)).resolves.toBe(true);
    const semTeste = montar(valido(), cookieCom(tokenValido()));
    await expect(semTeste.guard.canActivate(semTeste.ctx)).resolves.toBe(true);
  });
});
