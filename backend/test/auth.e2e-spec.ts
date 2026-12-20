import { randomUUID } from 'node:crypto';
import { NestExpressApplication } from '@nestjs/platform-express';
import { JwtService } from '@nestjs/jwt';
import bcrypt from 'bcrypt';
import request from 'supertest';
import { apagarEscritorios, comoOwner } from './acesso-owner';
import {
  criarApp,
  criarEscritorio,
  criarUsuario,
  cookieDe,
  login,
  prisma,
  tenant,
  type UsuarioTeste,
} from './auth-fixtures';

// Integracao com Postgres real (papel praxis_rh_app, sujeito a RLS).
const sufixo = randomUUID().slice(0, 8);
const emailAna = `ana${sufixo}@escritorio.com`;
const emailAnalista = `analista${sufixo}@escritorio.com`;
const emailInativo = `inativo${sufixo}@escritorio.com`;
const emailDesativado = `desativado${sufixo}@escritorio.com`;

let escritorioA: string;
let escritorioB: string;
let ana: UsuarioTeste;
let desativado: UsuarioTeste;
let app: NestExpressApplication;

beforeAll(async () => {
  escritorioA = await criarEscritorio(`A-${sufixo}`);
  escritorioB = await criarEscritorio(`B-${sufixo}`);
  ana = await criarUsuario(escritorioA, {
    nome: 'Ana Teste',
    email: emailAna,
    papel: 'ADMIN',
  });
  await criarUsuario(escritorioA, {
    nome: 'Analista Teste',
    email: emailAnalista,
    papel: 'ANALISTA',
  });
  await criarUsuario(escritorioA, {
    nome: 'Inativo Teste',
    email: emailInativo,
    ativo: false,
  });
  desativado = await criarUsuario(escritorioB, {
    nome: 'Desativado Teste',
    email: emailDesativado,
  });
  app = await criarApp();
});

afterAll(async () => {
  await app.close();
  await apagarEscritorios([escritorioA, escritorioB]);
  await prisma.$disconnect();
});

describe('POST /auth/login', () => {
  it('login correto: 200, corpo so com o usuario e cookie httpOnly SameSite=Strict (sem Secure fora de producao)', async () => {
    const antes = process.env.NODE_ENV;
    process.env.NODE_ENV = 'development';
    try {
      const res = await login(app, emailAna).expect(200);
      expect(res.body).toEqual({
        usuario: {
          id: ana.id,
          nome: 'Ana Teste',
          email: emailAna,
          papel: 'ADMIN',
        },
      });
      const cookie = (res.headers['set-cookie'] as unknown as string[]).find(
        (c) => c.startsWith('praxis_rh_acesso='),
      );
      expect(cookie).toBeDefined();
      expect(cookie).toMatch(/HttpOnly/);
      expect(cookie).toMatch(/SameSite=Strict/);
      expect(cookie).not.toMatch(/Secure/);
    } finally {
      process.env.NODE_ENV = antes;
    }
  });

  it('cookie de acesso ganha Secure quando NODE_ENV=production', async () => {
    const antes = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    try {
      const res = await login(app, emailAna).expect(200);
      const cookie = (res.headers['set-cookie'] as unknown as string[]).find(
        (c) => c.startsWith('praxis_rh_acesso='),
      );
      expect(cookie).toMatch(/Secure/);
    } finally {
      process.env.NODE_ENV = antes;
    }
  });

  it('senha errada, e-mail inexistente e usuario inativo: mesmo status e mesmo corpo', async () => {
    const senhaErrada = await login(app, emailAna, 'senha-errada-99').expect(
      401,
    );
    const inexistente = await login(
      app,
      `nao-existe${sufixo}@escritorio.com`,
    ).expect(401);
    const desativadoLogin = await login(app, emailInativo).expect(401);
    const corpo = {
      statusCode: 401,
      message: 'Credenciais invalidas',
    };
    expect(senhaErrada.body).toEqual(corpo);
    expect(inexistente.body).toEqual(corpo);
    expect(desativadoLogin.body).toEqual(corpo);
  });

  it('"  Ana@Escritorio.com " (espacos e maiusculas) loga o mesmo usuario', async () => {
    const res = await login(app, `  Ana${sufixo}@Escritorio.com `).expect(200);
    expect((res.body as { usuario: { email: string } }).usuario.email).toBe(
      emailAna,
    );
  });

  it('e-mail inexistente ainda roda o bcrypt.compare (sem atalho)', async () => {
    const spy = jest.spyOn(bcrypt, 'compare');
    try {
      await login(app, `ninguem${sufixo}@escritorio.com`).expect(401);
      expect(spy).toHaveBeenCalledTimes(1);
    } finally {
      spy.mockRestore();
    }
  });

  it('login correto grava LOGIN na auditoria do escritorio do usuario', async () => {
    const antes = await tenant.run(escritorioA, (tx) =>
      tx.auditoria.count({ where: { acao: 'LOGIN', usuarioId: ana.id } }),
    );
    await login(app, emailAna).expect(200);
    const linhas = await tenant.run(
      escritorioA,
      (tx) =>
        tx.auditoria.findMany({
          where: { acao: 'LOGIN', usuarioId: ana.id },
        }),
      { usuarioId: ana.id },
    );
    expect(linhas).toHaveLength(antes + 1);
    expect(linhas[0]).toMatchObject({
      escritorioId: escritorioA,
      usuarioId: ana.id,
      acao: 'LOGIN',
      alvo: `Usuario:${ana.id}`,
    });
  });
});

describe('guards de acesso', () => {
  it('GET /auth/eu com cookie: 200 com perfil e escritorio', async () => {
    const res = await login(app, emailAna).expect(200);
    const eu = await request(app.getHttpServer())
      .get('/auth/eu')
      .set('Cookie', cookieDe(res))
      .expect(200);
    expect(eu.body).toEqual({
      id: ana.id,
      nome: 'Ana Teste',
      email: emailAna,
      papel: 'ADMIN',
      escritorio: { id: escritorioA, nome: `A-${sufixo}` },
      modulos: [],
      testeAte: null,
      acesso: { situacao: 'LIBERADO', diasDeAtraso: 0, urlPagamento: null },
    });
  });

  it('GET /auth/eu com teste ativo: testeAte em ISO; sem teste: null', async () => {
    const teste = new Date('2027-01-15T12:00:00.000Z');
    await comoOwner(
      (tx) =>
        tx.escritorio.update({
          where: { id: escritorioA },
          data: { testeAte: teste },
        }),
      escritorioA,
    );
    try {
      const res = await login(app, emailAna).expect(200);
      const eu = await request(app.getHttpServer())
        .get('/auth/eu')
        .set('Cookie', cookieDe(res))
        .expect(200);
      expect((eu.body as { testeAte: unknown }).testeAte).toBe(
        teste.toISOString(),
      );
    } finally {
      await comoOwner(
        (tx) =>
          tx.escritorio.update({
            where: { id: escritorioA },
            data: { testeAte: null },
          }),
        escritorioA,
      );
    }
  });

  it('sem cookie: 401', async () => {
    await request(app.getHttpServer()).get('/auth/eu').expect(401);
  });

  it('usuario desativado depois do login: o token antigo recebe 401 na requisicao seguinte', async () => {
    const res = await login(app, emailDesativado).expect(200);
    const cookie = cookieDe(res);
    await request(app.getHttpServer())
      .get('/auth/eu')
      .set('Cookie', cookie)
      .expect(200);
    await tenant.run(escritorioB, (tx) =>
      tx.usuario.update({
        where: { id: desativado.id },
        data: { ativo: false },
      }),
    );
    await request(app.getHttpServer())
      .get('/auth/eu')
      .set('Cookie', cookie)
      .expect(401);
  });

  it('ANALISTA em rota @Papeis(ADMIN): 403; ADMIN: 200', async () => {
    const aAnalista = await login(app, emailAnalista).expect(200);
    await request(app.getHttpServer())
      .get('/teste/so-admin')
      .set('Cookie', cookieDe(aAnalista))
      .expect(403);
    const aAdmin = await login(app, emailAna).expect(200);
    await request(app.getHttpServer())
      .get('/teste/so-admin')
      .set('Cookie', cookieDe(aAdmin))
      .expect(200);
  });

  it('rota @Papeis sem cookie: 401 (nao 403)', async () => {
    await request(app.getHttpServer()).get('/teste/so-admin').expect(401);
  });

  it('toda rota sem @Publica exige cookie; so /saude, /auth/login e /auth/renovar ficam abertas', async () => {
    const roteador = (
      app.getHttpAdapter().getInstance() as unknown as {
        router: {
          stack: {
            route?: { path: string; methods: Record<string, boolean> };
          }[];
        };
      }
    ).router;
    const rotas = roteador.stack
      .filter((l) => l.route)
      .flatMap((l) =>
        Object.keys(l.route!.methods).map((m) => ({
          metodo: m,
          caminho: l.route!.path,
        })),
      );
    expect(rotas.length).toBeGreaterThan(3);
    const srv = app.getHttpServer();
    const envia: Record<string, (c: string) => request.Test> = {
      get: (c) => request(srv).get(c),
      post: (c) => request(srv).post(c),
      put: (c) => request(srv).put(c),
      patch: (c) => request(srv).patch(c),
      delete: (c) => request(srv).delete(c),
    };
    const naoAutenticadas: string[] = [];
    for (const { metodo, caminho } of rotas) {
      const res = await envia[metodo](caminho);
      if (res.status !== 401) naoAutenticadas.push(caminho);
    }
    // Login e renovar sao publicas (renovar so checa Origin); saude e publica por natureza;
    // as rotas do candidato (@Publica, sem cookie) respondem 404 link invalido ou 400, nunca 401.
    expect([...new Set(naoAutenticadas)].sort()).toEqual([
      '/auth/login',
      '/auth/renovar',
      '/publico/admissao',
      '/publico/admissao/dados',
      '/publico/admissao/dados-folha',
      '/publico/admissao/documentos/:tipo',
      '/publico/convite/aceitar',
      '/saude',
    ]);
  });

  it('/saude responde 200 sem cookie', async () => {
    const res = await request(app.getHttpServer()).get('/saude').expect(200);
    expect(res.body).toEqual({ status: 'ok' });
  });
});

describe('seguranca do token e do cookie', () => {
  const cookieAcesso = (token: string) => `praxis_rh_acesso=${token}`;
  // Sessao real da Ana (criada por um login): os tokens forjados abaixo apontam para ela, para
  // que o motivo do 401 seja o que cada teste quer provar, e nao a falta de sessaoId.
  let sessaoAna = '';
  beforeAll(async () => {
    const res = await login(app, emailAna).expect(200);
    sessaoAna = (
      JSON.parse(
        Buffer.from(
          cookieDe(res).split('=')[1].split('.')[1],
          'base64url',
        ).toString(),
      ) as { sessaoId: string }
    ).sessaoId;
  });
  const forjar = (payload: object, opcoes: object = {}) =>
    app
      .get(JwtService, { strict: false })
      .sign({ sessaoId: sessaoAna, ...payload }, opcoes);

  it('cookie: Path=/, Max-Age de 15 min; resposta sem cache e sem token nem hash no corpo', async () => {
    const res = await login(app, emailAna).expect(200);
    const cookie = (res.headers['set-cookie'] as unknown as string[]).find(
      (c) => c.startsWith('praxis_rh_acesso='),
    );
    expect(cookie).toMatch(/Path=\/(;|$)/);
    expect(cookie).toMatch(/Max-Age=900(;|$)/);
    expect(res.headers['cache-control']).toBe('no-store');
    const corpo = JSON.stringify(res.body);
    expect(corpo).not.toMatch(/eyJ|\$2[aby]\$|senha/i);
  });

  it('payload do JWT so tem sub, escritorioId, sessaoId, iat e exp (sem e-mail, papel nem hash)', async () => {
    const res = await login(app, emailAna).expect(200);
    const token = cookieDe(res).split('=')[1];
    const payload = JSON.parse(
      Buffer.from(token.split('.')[1], 'base64url').toString(),
    ) as Record<string, unknown>;
    expect(Object.keys(payload).sort()).toEqual([
      'escritorioId',
      'exp',
      'iat',
      'sessaoId',
      'sub',
    ]);
    expect(payload.sub).toBe(ana.id);
    expect(payload.escritorioId).toBe(escritorioA);
  });

  it('token assinado de verdade, mas com escritorioId de OUTRO escritorio: 401', async () => {
    const token = forjar({ sub: ana.id, escritorioId: escritorioB });
    await request(app.getHttpServer())
      .get('/auth/eu')
      .set('Cookie', cookieAcesso(token))
      .expect(401);
  });

  it('token assinado de verdade, de usuario inexistente: 401', async () => {
    const token = forjar({ sub: randomUUID(), escritorioId: escritorioA });
    await request(app.getHttpServer())
      .get('/auth/eu')
      .set('Cookie', cookieAcesso(token))
      .expect(401);
  });

  it('token de usuario ativo com escritorioId certo: 200 (controle dos testes acima)', async () => {
    const token = forjar({ sub: ana.id, escritorioId: escritorioA });
    await request(app.getHttpServer())
      .get('/auth/eu')
      .set('Cookie', cookieAcesso(token))
      .expect(200);
  });

  it('token assinado com sub que nao e UUID: 401 (nunca 500 vindo do banco)', async () => {
    const token = forjar({ sub: 'nao-e-uuid', escritorioId: escritorioA });
    await request(app.getHttpServer())
      .get('/auth/eu')
      .set('Cookie', cookieAcesso(token))
      .expect(401);
  });

  it('e-mail com mais de 254 caracteres: 400 antes de qualquer hash', async () => {
    const spy = jest.spyOn(bcrypt, 'compare');
    try {
      await login(app, `${'a'.repeat(250)}@escritorio.com`).expect(400);
      expect(spy).not.toHaveBeenCalled();
    } finally {
      spy.mockRestore();
    }
  });

  it('token expirado: 401', async () => {
    const token = forjar(
      { sub: ana.id, escritorioId: escritorioA },
      { expiresIn: -10 },
    );
    await request(app.getHttpServer())
      .get('/auth/eu')
      .set('Cookie', cookieAcesso(token))
      .expect(401);
  });

  it('token HS384 (mesmo segredo) e alg=none: 401 pela rota', async () => {
    const hs384 = forjar(
      { sub: ana.id, escritorioId: escritorioA },
      { algorithm: 'HS384' },
    );
    const b64 = (o: object) =>
      Buffer.from(JSON.stringify(o)).toString('base64url');
    const none = `${b64({ alg: 'none', typ: 'JWT' })}.${b64({
      sub: ana.id,
      escritorioId: escritorioA,
      exp: Math.floor(Date.now() / 1000) + 900,
    })}.`;
    for (const t of [hs384, none]) {
      await request(app.getHttpServer())
        .get('/auth/eu')
        .set('Cookie', cookieAcesso(t))
        .expect(401);
    }
  });

  it('senha de 73 bytes: 400 antes do bcrypt (sem custo de hash); 72 bytes chega ao bcrypt', async () => {
    const spy = jest.spyOn(bcrypt, 'compare');
    try {
      const longa = await login(app, emailAna, 'a'.repeat(73)).expect(400);
      expect(JSON.stringify(longa.body)).not.toContain('aaaaaaaa');
      expect(spy).not.toHaveBeenCalled();
      await login(app, emailAna, 'a'.repeat(72)).expect(401);
      expect(spy).toHaveBeenCalledTimes(1);
    } finally {
      spy.mockRestore();
    }
  });
});
