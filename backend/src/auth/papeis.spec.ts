import { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PapeisGuard } from './papeis';

// Contexto minimo: o guard so le o handler, a classe e o `user` da requisicao.
function ctxDe(user: unknown) {
  class Controller {}
  function handler() {
    return undefined;
  }
  return {
    getHandler: () => handler,
    getClass: () => Controller,
    switchToHttp: () => ({ getRequest: () => ({ user }) }),
  } as unknown as ExecutionContext;
}

describe('PapeisGuard', () => {
  const guard = new PapeisGuard(new Reflector());

  it('deixa passar rota sem @Papeis (qualquer autenticado)', () => {
    expect(guard.canActivate(ctxDe({ papel: 'ANALISTA' }))).toBe(true);
  });

  it('nega quando o papel do usuario nao esta na lista declarada', () => {
    const ctx = ctxDeComPapeis(['ADMIN'], { papel: 'ANALISTA' });
    expect(guard.canActivate(ctx)).toBe(false);
  });

  it('libera quando o papel esta na lista declarada', () => {
    const ctx = ctxDeComPapeis(['ADMIN'], { papel: 'ADMIN' });
    expect(guard.canActivate(ctx)).toBe(true);
  });

  it('nega com papel declarado e sem usuario (nunca passa por omissao)', () => {
    const ctx = ctxDeComPapeis(['ADMIN'], undefined);
    expect(guard.canActivate(ctx)).toBe(false);
  });

  it('lista vazia de @Papeis nega qualquer usuario', () => {
    const ctx = ctxDeComPapeis([], { papel: 'ADMIN' });
    expect(guard.canActivate(ctx)).toBe(false);
  });
});

// Handler com metadata `papeis` gravada (mesmo efeito do decorator @Papeis).
function ctxDeComPapeis(papeis: string[], user: unknown) {
  class Controller {}
  function handler() {
    return undefined;
  }
  Reflect.defineMetadata('papeis', papeis, handler);
  return {
    getHandler: () => handler,
    getClass: () => Controller,
    switchToHttp: () => ({ getRequest: () => ({ user }) }),
  } as unknown as ExecutionContext;
}
