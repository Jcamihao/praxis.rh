import { randomUUID } from 'node:crypto';
import { NestExpressApplication } from '@nestjs/platform-express';
import bcrypt from 'bcrypt';
import request from 'supertest';
import { apagarEscritorios } from './acesso-owner';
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
    });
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

  it('toda rota sem @Publica exige cookie; so /saude e /auth/login ficam abertas', async () => {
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
    expect([...new Set(naoAutenticadas)].sort()).toEqual([
      '/auth/login',
      '/saude',
    ]);
  });

  it('/saude responde 200 sem cookie', async () => {
    const res = await request(app.getHttpServer()).get('/saude').expect(200);
    expect(res.body).toEqual({ status: 'ok' });
  });
});
