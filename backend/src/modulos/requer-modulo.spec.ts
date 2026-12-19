import { randomUUID } from 'node:crypto';
import { ExecutionContext, ForbiddenException } from '@nestjs/common';

import { Reflector } from '@nestjs/core';
import { AuditoriaService } from '../auditoria/auditoria.service';
import type { UsuarioAutenticado } from '../auth/jwt-auth.guard';
import { ModuloGuard } from './requer-modulo';
import { ModulosService } from './modulos.service';

const ESCRITORIO = randomUUID();
const USUARIO = randomUUID();

// Guard com reflector de metadado fixo (o modulo exigido) e tx falso.
function montar(
  modulo: string | undefined,
  ativo: boolean | null,
  user: UsuarioAutenticado | null = {
    usuarioId: USUARIO,
    escritorioId: ESCRITORIO,
    papel: 'ANALISTA',
    sessaoId: randomUUID(),
  },
  restritos: string[] = [],
) {
  const contratados = ativo === true && modulo ? [modulo] : [];
  const findMany = jest.fn((args: { where: { usuarioId?: string } }) =>
    Promise.resolve(
      args.where.usuarioId
        ? restritos.map((m) => ({ usuarioId: USUARIO, modulo: m }))
        : contratados.map((m) => ({ modulo: m })),
    ),
  );
  const tx = {
    moduloEscritorio: { findMany },
    usuarioModulo: { findMany },
  };
  const run = jest.fn((_e: string, fn: (t: unknown) => unknown) => fn(tx));
  const tenant = { run };
  const reflector = new Reflector();
  jest.spyOn(reflector, 'getAllAndOverride').mockImplementation(() => modulo);
  const req: { user?: UsuarioAutenticado } = { user: user ?? undefined };
  const ctx = {
    getHandler: () => undefined,
    getClass: () => undefined,
    switchToHttp: () => ({ getRequest: () => req }),
  } as unknown as ExecutionContext;
  const guard = new ModuloGuard(
    reflector,
    tenant as never,
    new ModulosService(new AuditoriaService()),
  );
  return { guard, ctx, run, findMany };
}

// Captura o erro lancado (tipado): a promessa tem de falhar.
const falha = (p: Promise<unknown>) =>
  p.then(
    () => {
      throw new Error('esperava falha');
    },
    (e: unknown) => e as ForbiddenException,
  );

const recusa = {
  statusCode: 403,
  message: 'Modulo nao contratado',
};

describe('ModuloGuard', () => {
  it('rota sem @RequerModulo: passa sem tocar o banco', async () => {
    const { guard, ctx, run } = montar(undefined, null);
    await expect(guard.canActivate(ctx)).resolves.toBe(true);
    expect(run).not.toHaveBeenCalled();
  });

  it('modulo ativo: passa', async () => {
    const { guard, ctx } = montar('ADMISSAO', true);
    await expect(guard.canActivate(ctx)).resolves.toBe(true);
  });

  it('busca os contratados DENTRO do escritorio do usuario autenticado (WHERE explicito, alem do RLS)', async () => {
    const { guard, ctx, run, findMany } = montar('ADMISSAO', true);
    await guard.canActivate(ctx);
    expect(run).toHaveBeenCalledWith(ESCRITORIO, expect.any(Function), {
      usuarioId: USUARIO,
    });
    expect(findMany).toHaveBeenCalledWith({
      where: { escritorioId: ESCRITORIO, ativo: true },
      select: { modulo: true },
    });
  });

  it('ANALISTA restrito a outro modulo: 403 mesmo com o modulo contratado', async () => {
    const { guard, ctx } = montar('PONTO', true, undefined, ['FOLHA']);
    const erro = await falha(guard.canActivate(ctx));
    expect(erro.getResponse()).toEqual(recusa);
  });

  it('ANALISTA restrito ao proprio modulo: passa', async () => {
    const { guard, ctx } = montar('FOLHA', true, undefined, ['FOLHA']);
    await expect(guard.canActivate(ctx)).resolves.toBe(true);
  });

  it('modulo inativo: 403 com a mensagem exata', async () => {
    const { guard, ctx } = montar('ADMISSAO', false);
    const erro = await falha(guard.canActivate(ctx));
    expect(erro).toBeInstanceOf(ForbiddenException);
    expect(erro.getResponse()).toEqual(recusa);
  });

  it('modulo ausente (sem linha): 403 com a mesma mensagem', async () => {
    const { guard, ctx } = montar('PESSOAS', null);
    const erro = await falha(guard.canActivate(ctx));
    expect(erro).toBeInstanceOf(ForbiddenException);
    expect(erro.getResponse()).toEqual(recusa);
  });

  it('sem usuario no request (guard fora de ordem): nega com 403, nunca passa', async () => {
    const { guard, ctx, run } = montar('ADMISSAO', true, null);
    await expect(guard.canActivate(ctx)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    expect(run).not.toHaveBeenCalled();
  });

  it('erro de banco na consulta: o guard falha fechado (rejeita, nunca devolve true)', async () => {
    const { guard, ctx, run } = montar('ADMISSAO', true);
    (run as jest.Mock).mockRejectedValueOnce(new Error('banco fora'));
    await expect(guard.canActivate(ctx)).rejects.toThrow('banco fora');
  });
});
