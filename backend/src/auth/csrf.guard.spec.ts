import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { CsrfGuard, OrigemApenas } from './csrf.guard';

const ORIGEM = 'https://app.exemplo.com';
const TOKEN = 'A'.repeat(43);
const OUTRO = 'B'.repeat(43);

type Cab = Record<string, string | string[] | undefined>;

// Monta o contexto HTTP e o guard. `origemApenas` simula @OrigemApenas() na rota.
function montar(
  method: string,
  headers: Cab,
  origemApenas = false,
  origens = ORIGEM,
) {
  process.env.PRAXIS_RH_ORIGENS = origens;
  const req = { method, headers };
  const reflector = new Reflector();
  jest
    .spyOn(reflector, 'getAllAndOverride')
    .mockImplementation((chave: unknown) =>
      chave === 'origemApenas' ? origemApenas : undefined,
    );
  const ctx = {
    getHandler: () => undefined,
    getClass: () => undefined,
    switchToHttp: () => ({ getRequest: () => req }),
  } as unknown as ExecutionContext;
  return { guard: new CsrfGuard(reflector), ctx };
}

const comCookie = (cookie: string, extra: Cab = {}): Cab => ({
  origin: ORIGEM,
  cookie,
  'x-csrf-token': TOKEN,
  ...extra,
});
const autenticado = (extra: Cab = {}) =>
  comCookie(`praxis_rh_acesso=jwt; praxis_rh_csrf=${TOKEN}`, extra);

afterEach(() => {
  delete process.env.PRAXIS_RH_ORIGENS;
});

describe('CsrfGuard: metodos seguros', () => {
  it('GET nao exige CSRF nem Origin, mesmo com cookie de acesso', () => {
    const { guard, ctx } = montar('GET', { cookie: 'praxis_rh_acesso=jwt' });
    expect(guard.canActivate(ctx)).toBe(true);
  });
});

describe('CsrfGuard: requisicao autenticada por cookie (POST)', () => {
  it('cookie e header iguais e Origin permitida: passa', () => {
    const { guard, ctx } = montar('POST', autenticado());
    expect(guard.canActivate(ctx)).toBe(true);
  });

  it('sem x-csrf-token: 403', () => {
    const { guard, ctx } = montar(
      'POST',
      autenticado({ 'x-csrf-token': undefined }),
    );
    expect(() => guard.canActivate(ctx)).toThrow(ForbiddenException);
  });

  it('x-csrf-token diferente do cookie: 403', () => {
    const { guard, ctx } = montar(
      'POST',
      autenticado({ 'x-csrf-token': OUTRO }),
    );
    expect(() => guard.canActivate(ctx)).toThrow(ForbiddenException);
  });

  it('header vazio com cookie ausente ou vazio: 403 (nao pode casar vazio com vazio)', () => {
    const semCookie = montar('POST', {
      origin: ORIGEM,
      cookie: 'praxis_rh_acesso=jwt',
      'x-csrf-token': '',
    });
    expect(() => semCookie.guard.canActivate(semCookie.ctx)).toThrow(
      ForbiddenException,
    );
    const cookieVazio = montar('POST', {
      origin: ORIGEM,
      cookie: 'praxis_rh_acesso=jwt; praxis_rh_csrf=',
      'x-csrf-token': '',
    });
    expect(() => cookieVazio.guard.canActivate(cookieVazio.ctx)).toThrow(
      ForbiddenException,
    );
  });

  it('token com formato errado (menos de 43 caracteres) e recusado mesmo igual', () => {
    const curto = 'C'.repeat(20);
    const { guard, ctx } = montar('POST', {
      origin: ORIGEM,
      cookie: `praxis_rh_acesso=jwt; praxis_rh_csrf=${curto}`,
      'x-csrf-token': curto,
    });
    expect(() => guard.canActivate(ctx)).toThrow(ForbiddenException);
  });

  it('Origin de fora da lista: 403', () => {
    const { guard, ctx } = montar(
      'POST',
      autenticado({ origin: 'https://evil.com' }),
    );
    expect(() => guard.canActivate(ctx)).toThrow(ForbiddenException);
  });

  it('sem Origin: 403', () => {
    const { guard, ctx } = montar('POST', autenticado({ origin: undefined }));
    expect(() => guard.canActivate(ctx)).toThrow(ForbiddenException);
  });

  it('Origin com prefixo da origem permitida (sufixo .evil.com): 403 (comparacao exata)', () => {
    const { guard, ctx } = montar(
      'POST',
      autenticado({ origin: `${ORIGEM}.evil.com` }),
    );
    expect(() => guard.canActivate(ctx)).toThrow(ForbiddenException);
  });

  it('sem cookie csrf E sem header csrf (cookie de acesso presente): 403 (ausente nao casa com ausente)', () => {
    const { guard, ctx } = montar('POST', {
      origin: ORIGEM,
      cookie: 'praxis_rh_acesso=jwt',
    });
    expect(() => guard.canActivate(ctx)).toThrow(ForbiddenException);
  });

  it.each([
    [
      'subdominio que contem a origem como sufixo',
      'https://evil.app.exemplo.com',
    ],
    ['esquema diferente', 'http://app.exemplo.com'],
    ['porta diferente', 'https://app.exemplo.com:8443'],
    ['barra no fim', 'https://app.exemplo.com/'],
    ['caixa diferente', 'HTTPS://APP.EXEMPLO.COM'],
    ['espaco no fim', 'https://app.exemplo.com '],
    ['origem seguida de caminho', 'https://app.exemplo.com/x'],
  ])('Origin com %s: 403 (comparacao exata)', (_n, origem) => {
    const { guard, ctx } = montar('POST', autenticado({ origin: origem }));
    expect(() => guard.canActivate(ctx)).toThrow(ForbiddenException);
  });

  it('Origin repetida (array): 403', () => {
    const { guard, ctx } = montar(
      'POST',
      autenticado({ origin: [ORIGEM, ORIGEM] }),
    );
    expect(() => guard.canActivate(ctx)).toThrow(ForbiddenException);
  });

  it('Origin "null": 403', () => {
    const { guard, ctx } = montar('POST', autenticado({ origin: 'null' }));
    expect(() => guard.canActivate(ctx)).toThrow(ForbiddenException);
  });

  it('sem cookie de acesso nao ha credencial ambiente: o guard deixa o JWT responder 401', () => {
    const { guard, ctx } = montar('POST', { origin: 'https://evil.com' });
    expect(guard.canActivate(ctx)).toBe(true);
  });
});

describe('CsrfGuard: @OrigemApenas (login e renovar)', () => {
  it('so checa Origin: passa sem x-csrf-token', () => {
    const { guard, ctx } = montar('POST', { origin: ORIGEM }, true);
    expect(guard.canActivate(ctx)).toBe(true);
  });

  it('Origin de fora: 403 mesmo sem CSRF', () => {
    const { guard, ctx } = montar('POST', { origin: 'https://evil.com' }, true);
    expect(() => guard.canActivate(ctx)).toThrow(ForbiddenException);
  });

  it('sem Origin: 403', () => {
    const { guard, ctx } = montar('POST', {}, true);
    expect(() => guard.canActivate(ctx)).toThrow(ForbiddenException);
  });
});

describe('lista de origens (PRAXIS_RH_ORIGENS)', () => {
  it('compara com a lista inteira: origem da lista passa, prefixo de origem da lista nao', () => {
    const { guard, ctx } = montar(
      'POST',
      { origin: 'https://app.exemplo.com' },
      true,
      'https://app.exemplo.com,https://admin.exemplo.com',
    );
    expect(guard.canActivate(ctx)).toBe(true);
    const outro = montar(
      'POST',
      { origin: 'https://app.exemplo.com.evil.com' },
      true,
      'https://app.exemplo.com',
    );
    expect(() => outro.guard.canActivate(outro.ctx)).toThrow(
      ForbiddenException,
    );
  });

  it('a @OrigemApenas usada no decorator e so metadado (contrato do guard)', () => {
    expect(OrigemApenas()).toBeDefined();
  });
});

describe('CsrfGuard: @SemCsrf (rotas publicas do candidato)', () => {
  it('sem cookie de acesso e sem CSRF nem Origin: passa', () => {
    const reflector = new Reflector();
    jest
      .spyOn(reflector, 'getAllAndOverride')
      .mockImplementation((chave: unknown) =>
        chave === 'semCsrf' ? true : undefined,
      );
    const req = { method: 'PUT', headers: {} };
    const ctx = {
      getHandler: () => undefined,
      getClass: () => undefined,
      switchToHttp: () => ({ getRequest: () => req }),
    } as unknown as ExecutionContext;
    expect(new CsrfGuard(reflector).canActivate(ctx)).toBe(true);
  });

  it('com cookie de acesso de analista no mesmo pedido e sem x-csrf-token: passa', () => {
    const reflector = new Reflector();
    jest
      .spyOn(reflector, 'getAllAndOverride')
      .mockImplementation((chave: unknown) =>
        chave === 'semCsrf' ? true : undefined,
      );
    const req = {
      method: 'PUT',
      headers: { cookie: 'praxis_rh_acesso=jwt-de-analista' },
    };
    const ctx = {
      getHandler: () => undefined,
      getClass: () => undefined,
      switchToHttp: () => ({ getRequest: () => req }),
    } as unknown as ExecutionContext;
    expect(new CsrfGuard(reflector).canActivate(ctx)).toBe(true);
  });
});
