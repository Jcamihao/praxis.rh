import type { Response } from 'express';
import {
  COOKIE_ACESSO,
  COOKIE_CSRF,
  COOKIE_REFRESH,
  definirCookies,
  FORMATO_TOKEN,
  limparCookies,
  lerCookie,
  novoToken,
} from './cookies';

type Chamada = [string, string, Record<string, unknown>];

// Res falso: so registra o que cookie/clearCookie receberam.
function resFalso() {
  const cookie: Chamada[] = [];
  const limpa: Chamada[] = [];
  const res = {
    cookie: (n: string, v: string, o: Record<string, unknown>) =>
      cookie.push([n, v, o]),
    clearCookie: (n: string, o: Record<string, unknown>) =>
      limpa.push([n, '', o]),
  };
  return { res: res as unknown as Response, cookie, limpa };
}

const tokens = {
  acesso: 'a.b.c',
  refresh: novoToken(),
  csrf: novoToken(),
};

describe('definirCookies (atributos dos 3 cookies)', () => {
  it('acesso: httpOnly, SameSite=Strict, Path=/, 15 min, sem Secure fora de producao', () => {
    const { res, cookie } = resFalso();
    definirCookies(res, tokens, { NODE_ENV: 'development' });
    const [nome, valor, o] = cookie.find(([n]) => n === COOKIE_ACESSO)!;
    expect(nome).toBe('praxis_rh_acesso');
    expect(valor).toBe(tokens.acesso);
    expect(o).toMatchObject({
      httpOnly: true,
      sameSite: 'strict',
      path: '/',
      maxAge: 900_000,
      secure: false,
    });
  });

  it('refresh: httpOnly, SameSite=Strict, 7 dias, Path restrito a /auth (nunca /)', () => {
    const { res, cookie } = resFalso();
    definirCookies(res, tokens, { NODE_ENV: 'development' });
    const [nome, valor, o] = cookie.find(([n]) => n === COOKIE_REFRESH)!;
    expect(nome).toBe('praxis_rh_refresh');
    expect(valor).toBe(tokens.refresh);
    expect(o).toMatchObject({
      httpOnly: true,
      sameSite: 'strict',
      path: '/auth',
      maxAge: 7 * 24 * 3600 * 1000,
    });
    expect(o.path).not.toBe('/');
  });

  it('csrf: legivel por JS (httpOnly false), SameSite=Strict, Path=/', () => {
    const { res, cookie } = resFalso();
    definirCookies(res, tokens, { NODE_ENV: 'development' });
    const [nome, valor, o] = cookie.find(([n]) => n === COOKIE_CSRF)!;
    expect(nome).toBe('praxis_rh_csrf');
    expect(valor).toBe(tokens.csrf);
    expect(o).toMatchObject({ httpOnly: false, sameSite: 'strict', path: '/' });
  });

  it('NODE_ENV=production: os 3 cookies ganham Secure', () => {
    const { res, cookie } = resFalso();
    definirCookies(res, tokens, { NODE_ENV: 'production' });
    expect(cookie).toHaveLength(3);
    for (const [, , o] of cookie) expect(o.secure).toBe(true);
  });
});

describe('limparCookies', () => {
  it('apaga os 3 cookies com o mesmo Path de quando foram criados', () => {
    const { res, limpa } = resFalso();
    limparCookies(res, { NODE_ENV: 'development' });
    const porNome = Object.fromEntries(limpa.map(([n, , o]) => [n, o.path]));
    expect(porNome).toEqual({
      praxis_rh_acesso: '/',
      praxis_rh_refresh: '/auth',
      praxis_rh_csrf: '/',
    });
  });
});

describe('lerCookie', () => {
  it('le pelo nome, ignora parecidos e vale o primeiro quando repetido', () => {
    expect(lerCookie('x=1; praxis_rh_acesso=abc; y=2', COOKIE_ACESSO)).toBe(
      'abc',
    );
    expect(lerCookie('praxis_rh_acesso_x=1', COOKIE_ACESSO)).toBeUndefined();
    expect(
      lerCookie('praxis_rh_acesso=1; praxis_rh_acesso=2', COOKIE_ACESSO),
    ).toBe('1');
  });

  it('valor vazio ou mal codificado conta como ausente', () => {
    expect(lerCookie('praxis_rh_acesso=', COOKIE_ACESSO)).toBeUndefined();
    expect(
      lerCookie('praxis_rh_acesso=%E0%A4%A', COOKIE_ACESSO),
    ).toBeUndefined();
  });
});

describe('novoToken', () => {
  it('tem 256 bits: 43 caracteres base64url, e muda a cada chamada', () => {
    const a = novoToken();
    expect(a).toMatch(FORMATO_TOKEN);
    expect(a).toHaveLength(43);
    expect(novoToken()).not.toBe(a);
  });

  it('sem baixa entropia: 300 tokens todos distintos e com bytes variados', () => {
    const tokens = Array.from({ length: 300 }, () => novoToken());
    expect(new Set(tokens).size).toBe(300);
    // 32 bytes aleatorios tem ~30 valores distintos; padding fixo ou 1 byte aleatorio fica bem abaixo.
    for (const t of tokens.slice(0, 20)) {
      expect(new Set(Buffer.from(t, 'base64url')).size).toBeGreaterThan(16);
    }
  });
});
