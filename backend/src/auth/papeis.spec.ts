import { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtAuthGuard, PUBLICA } from './jwt-auth.guard';
import { modoDeAcessoDe } from './modo-de-acesso';
import {
  CHAVE_PAPEIS,
  CHAVE_QUALQUER_AUTENTICADO,
  PapeisGuard,
} from './papeis';

type Anotacoes = {
  papeis?: string[];
  qualquerAutenticado?: boolean;
  publica?: boolean;
  classePapeis?: string[];
};

// Contexto minimo: o guard so le o handler, a classe e o `user` da requisicao.
function ctxDe(user: unknown, anotacoes: Anotacoes = {}): ExecutionContext {
  class Controller {}
  function handler() {
    return undefined;
  }
  if (anotacoes.papeis)
    Reflect.defineMetadata(CHAVE_PAPEIS, anotacoes.papeis, handler);
  if (anotacoes.qualquerAutenticado) {
    Reflect.defineMetadata(CHAVE_QUALQUER_AUTENTICADO, true, handler);
  }
  if (anotacoes.publica) Reflect.defineMetadata(PUBLICA, true, handler);
  if (anotacoes.classePapeis) {
    Reflect.defineMetadata(CHAVE_PAPEIS, anotacoes.classePapeis, Controller);
  }
  return {
    getHandler: () => handler,
    getClass: () => Controller,
    switchToHttp: () => ({ getRequest: () => ({ user }) }),
  } as unknown as ExecutionContext;
}

describe('PapeisGuard (padrao negar)', () => {
  const guard = new PapeisGuard(new Reflector());

  it('nega rota sem nenhuma anotacao, mesmo para usuario logado', () => {
    expect(guard.canActivate(ctxDe({ papel: 'ADMIN' }))).toBe(false);
  });

  it('@Publica vence @Papeis na mesma rota (sem usuario, libera)', () => {
    const ctx = ctxDe(undefined, { publica: true, papeis: ['ADMIN'] });
    expect(guard.canActivate(ctx)).toBe(true);
  });

  it('libera rota @Publica sem usuario', () => {
    expect(guard.canActivate(ctxDe(undefined, { publica: true }))).toBe(true);
  });

  it('@QualquerAutenticado libera qualquer papel logado', () => {
    const ctx = ctxDe({ papel: 'ANALISTA' }, { qualquerAutenticado: true });
    expect(guard.canActivate(ctx)).toBe(true);
  });

  it('@QualquerAutenticado nega sem usuario', () => {
    expect(
      guard.canActivate(ctxDe(undefined, { qualquerAutenticado: true })),
    ).toBe(false);
  });

  it('nega quando o papel do usuario nao esta na lista declarada', () => {
    const ctx = ctxDe({ papel: 'ANALISTA' }, { papeis: ['ADMIN'] });
    expect(guard.canActivate(ctx)).toBe(false);
  });

  it('libera quando o papel esta na lista declarada', () => {
    const ctx = ctxDe({ papel: 'ADMIN' }, { papeis: ['ADMIN'] });
    expect(guard.canActivate(ctx)).toBe(true);
  });

  it('nega com papel declarado e sem usuario', () => {
    expect(guard.canActivate(ctxDe(undefined, { papeis: ['ADMIN'] }))).toBe(
      false,
    );
  });

  it('lista vazia de @Papeis nega qualquer usuario', () => {
    expect(guard.canActivate(ctxDe({ papel: 'ADMIN' }, { papeis: [] }))).toBe(
      false,
    );
  });

  it('@Papeis do metodo vence o da classe', () => {
    const ctx = ctxDe(
      { papel: 'ANALISTA' },
      { papeis: ['ADMIN'], classePapeis: ['ADMIN', 'ANALISTA'] },
    );
    expect(guard.canActivate(ctx)).toBe(false);
  });

  it('@Papeis na classe vale quando o metodo nao tem anotacao', () => {
    const ctx = ctxDe(
      { papel: 'ANALISTA' },
      { classePapeis: ['ADMIN', 'ANALISTA'] },
    );
    expect(guard.canActivate(ctx)).toBe(true);
  });
});

// O alvo mais proximo vence: o handler decide sozinho se tiver QUALQUER anotacao; so sem nenhuma vale a classe.
type Alvo = 'publica' | 'qualquer' | ['ADMIN'] | ['ADMIN', 'ANALISTA'] | null;
function ctxEmCamadas(user: unknown, handlerAlvo: Alvo, classeAlvo: Alvo) {
  class Controller {}
  function handler() {
    return undefined;
  }
  const marcar = (alvo: Alvo, onde: object) => {
    if (alvo === 'publica') Reflect.defineMetadata(PUBLICA, true, onde);
    else if (alvo === 'qualquer') {
      Reflect.defineMetadata(CHAVE_QUALQUER_AUTENTICADO, true, onde);
    } else if (alvo) Reflect.defineMetadata(CHAVE_PAPEIS, alvo, onde);
  };
  marcar(handlerAlvo, handler);
  marcar(classeAlvo, Controller);
  return {
    getHandler: () => handler,
    getClass: () => Controller,
    switchToHttp: () => ({ getRequest: () => ({ user, headers: {} }) }),
  } as unknown as ExecutionContext;
}

describe('o alvo mais proximo vence (handler x classe)', () => {
  const guard = new PapeisGuard(new Reflector());
  const admin = { papel: 'ADMIN' };
  const analista = { papel: 'ANALISTA' };
  const ambos: Alvo = ['ADMIN', 'ANALISTA'];
  const soAdmin: Alvo = ['ADMIN'];

  // handler, classe, usuario, esperado no PapeisGuard, esperado "publica" para o JwtAuthGuard
  it.each([
    [
      'classe publica + handler Papeis ADMIN: anonimo nega',
      soAdmin,
      'publica',
      undefined,
      false,
      false,
    ],
    [
      'classe publica + handler Papeis ADMIN: ANALISTA nega',
      soAdmin,
      'publica',
      analista,
      false,
      false,
    ],
    [
      'classe publica + handler Papeis ADMIN: ADMIN libera',
      soAdmin,
      'publica',
      admin,
      true,
      false,
    ],
    [
      'classe Papeis ADMIN + handler publica: anonimo libera',
      'publica',
      soAdmin,
      undefined,
      true,
      true,
    ],
    [
      'classe qualquer + handler Papeis ADMIN: ANALISTA nega',
      soAdmin,
      'qualquer',
      analista,
      false,
      false,
    ],
    [
      'classe qualquer + handler Papeis ADMIN: ADMIN libera',
      soAdmin,
      'qualquer',
      admin,
      true,
      false,
    ],
    [
      'classe Papeis ADMIN + handler qualquer: ANALISTA libera',
      'qualquer',
      soAdmin,
      analista,
      true,
      false,
    ],
    [
      'classe Papeis ADMIN + handler qualquer: anonimo nega',
      'qualquer',
      soAdmin,
      undefined,
      false,
      false,
    ],
    [
      'classe publica + handler qualquer: anonimo nega',
      'qualquer',
      'publica',
      undefined,
      false,
      false,
    ],
    [
      'classe qualquer + handler publica: anonimo libera',
      'publica',
      'qualquer',
      undefined,
      true,
      true,
    ],
    [
      'classe Papeis ambos + handler Papeis ADMIN: ANALISTA nega',
      soAdmin,
      ambos,
      analista,
      false,
      false,
    ],
    [
      'classe Papeis ADMIN + handler Papeis ambos: ANALISTA libera',
      ambos,
      soAdmin,
      analista,
      true,
      false,
    ],
    [
      'classe publica sem anotacao no handler: anonimo libera',
      null,
      'publica',
      undefined,
      true,
      true,
    ],
    [
      'classe qualquer sem anotacao no handler: ANALISTA libera',
      null,
      'qualquer',
      analista,
      true,
      false,
    ],
    ['nada em lugar nenhum: nega', null, null, admin, false, false],
  ] as [string, Alvo, Alvo, unknown, boolean, boolean][])(
    '%s',
    (_nome, handlerAlvo, classeAlvo, user, esperado, publicaNoJwt) => {
      const ctx = ctxEmCamadas(user, handlerAlvo, classeAlvo);
      expect(guard.canActivate(ctx)).toBe(esperado);
      // JwtAuthGuard e PapeisGuard leem a MESMA regra: so e publica no JWT se o mais proximo e @Publica.
      const modo = modoDeAcessoDe(
        new Reflector(),
        ctx.getHandler(),
        ctx.getClass(),
      );
      expect(modo.tipo === 'PUBLICA').toBe(publicaNoJwt);
    },
  );

  it('JwtAuthGuard: classe publica + handler Papeis NAO e publica (401 sem cookie)', async () => {
    const jwt = new JwtAuthGuard(new Reflector(), {} as never, {} as never);
    const ctx = ctxEmCamadas(undefined, soAdmin, 'publica');
    await expect(jwt.canActivate(ctx)).rejects.toThrow();
  });

  it('JwtAuthGuard: handler publica em classe Papeis passa sem cookie', async () => {
    const jwt = new JwtAuthGuard(new Reflector(), {} as never, {} as never);
    const ctx = ctxEmCamadas(undefined, 'publica', soAdmin);
    await expect(jwt.canActivate(ctx)).resolves.toBe(true);
  });
});
