import { randomUUID } from 'node:crypto';
import { NestExpressApplication } from '@nestjs/platform-express';
import { JwtService } from '@nestjs/jwt';
import request from 'supertest';
import { apagarEscritorios, comoOwner } from './acesso-owner';
import {
  criarApp,
  criarEscritorio,
  criarUsuario,
  cookieDe,
  cookiesSessao,
  csrfDe,
  login,
  ORIGEM_TESTE,
  prisma,
  tenant,
  type UsuarioTeste,
} from './auth-fixtures';
import { sha256 } from '../src/auth/sessao.service';

// Sessao com refresh rotativo, cookies e CSRF, contra Postgres real (papel praxis_rh_app).
const sufixo = randomUUID().slice(0, 8);
const emailAna = `ana-ses${sufixo}@escritorio.com`;
const emailBeto = `beto-ses${sufixo}@escritorio.com`;
const emailOutro = `outro-ses${sufixo}@escritorio.com`;
const emailFora = `fora-ses${sufixo}@outro.com`;

let escritorioA: string;
let escritorioB: string;
let ana: UsuarioTeste;
let beto: UsuarioTeste;
let outro: UsuarioTeste;
let fora: UsuarioTeste;
let app: NestExpressApplication;

beforeAll(async () => {
  escritorioA = await criarEscritorio(`SesA-${sufixo}`);
  escritorioB = await criarEscritorio(`SesB-${sufixo}`);
  ana = await criarUsuario(escritorioA, {
    nome: 'Ana',
    email: emailAna,
    papel: 'ADMIN',
  });
  beto = await criarUsuario(escritorioA, { nome: 'Beto', email: emailBeto });
  outro = await criarUsuario(escritorioA, { nome: 'Outro', email: emailOutro });
  fora = await criarUsuario(escritorioB, { nome: 'Fora', email: emailFora });
  app = await criarApp();
});

afterAll(async () => {
  await app.close();
  await apagarEscritorios([escritorioA, escritorioB]);
  await prisma.$disconnect();
});

// Lista de atributos de um Set-Cookie: nome -> { valor, atributos em minusculas }.
function atributos(res: { headers: Record<string, unknown> }) {
  const linhas = (res.headers['set-cookie'] ?? []) as string[];
  return Object.fromEntries(
    linhas.map((l) => {
      const [par, ...resto] = l.split(';');
      const [nome] = par.split('=');
      return [
        nome,
        {
          valor: par.slice(nome.length + 1),
          attrs: resto.map((a) => a.trim().toLowerCase()),
        },
      ];
    }),
  ) as Record<string, { valor: string; attrs: string[] }>;
}

const renovarCom = (refresh: string, origin = ORIGEM_TESTE) =>
  request(app.getHttpServer())
    .post('/auth/renovar')
    .set('Origin', origin)
    .set('Cookie', `praxis_rh_refresh=${refresh}`);

const refreshDe = (res: { headers: Record<string, unknown> }) =>
  cookieDe(res, 'praxis_rh_refresh').split('=')[1];

// Sessao (linha) do usuario, lida como dono do banco (fora do RLS do app).
async function sessoesDe(escritorioId: string, usuarioId: string) {
  return comoOwner(
    (tx) =>
      tx.sessao.findMany({
        where: { usuarioId },
        orderBy: { criadoEm: 'asc' },
      }),
    escritorioId,
  );
}

describe('login cria a sessao e define os 3 cookies', () => {
  it('acesso httpOnly; refresh httpOnly com Path=/auth; csrf legivel por JS; SameSite=Strict em todos', async () => {
    const res = await login(app, emailAna).expect(200);
    const c = atributos(res);
    expect(Object.keys(c).sort()).toEqual([
      'praxis_rh_acesso',
      'praxis_rh_csrf',
      'praxis_rh_refresh',
    ]);
    expect(c.praxis_rh_acesso.attrs).toEqual(
      expect.arrayContaining([
        'httponly',
        'samesite=strict',
        'path=/',
        'max-age=900',
      ]),
    );
    expect(c.praxis_rh_refresh.attrs).toEqual(
      expect.arrayContaining(['httponly', 'samesite=strict', 'path=/auth']),
    );
    expect(c.praxis_rh_refresh.attrs.join(';')).toMatch(/max-age=604800/);
    expect(c.praxis_rh_csrf.attrs).not.toContain('httponly');
    expect(c.praxis_rh_csrf.attrs).toEqual(
      expect.arrayContaining(['samesite=strict', 'path=/']),
    );
    expect(c.praxis_rh_csrf.valor).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(c.praxis_rh_refresh.valor).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(res.headers['cache-control']).toBe('no-store');
  });

  it('cria a linha de Sessao: so o hash do refresh vai ao banco, nunca o token cru', async () => {
    const res = await login(app, emailBeto).expect(200);
    const refresh = refreshDe(res);
    const linhas = await sessoesDe(escritorioA, beto.id);
    expect(linhas.map((l) => l.hashRefresh)).toContain(sha256(refresh));
    expect(JSON.stringify(linhas)).not.toContain(refresh);
    expect(linhas.every((l) => /^[0-9a-f]{64}$/.test(l.hashRefresh))).toBe(
      true,
    );
  });
});

describe('renovar (POST /auth/renovar)', () => {
  it('refresh valido: 204 com cookies novos; o anterior e invalidado (reuso depois dá 401)', async () => {
    const res1 = await login(app, emailAna).expect(200);
    const r1 = refreshDe(res1);
    const res2 = await renovarCom(r1).expect(204);
    const r2 = refreshDe(res2);
    expect(r2).not.toBe(r1);
    expect(cookiesSessao(res2)).toContain('praxis_rh_acesso=');
    await renovarCom(r1).expect(401);
  });

  it('refresh expirado: 401', async () => {
    const res = await login(app, emailAna).expect(200);
    const sessoes = await sessoesDe(escritorioA, ana.id);
    const ultima = sessoes[sessoes.length - 1];
    await comoOwner(
      (tx) =>
        tx.sessao.update({
          where: { id: ultima.id },
          data: { expiraEm: new Date(Date.now() - 1000) },
        }),
      escritorioA,
    );
    await renovarCom(refreshDe(res)).expect(401);
  });

  it('refresh revogado (logout antes): 401', async () => {
    const res = await login(app, emailAna).expect(200);
    const r = refreshDe(res);
    await request(app.getHttpServer())
      .post('/auth/sair')
      .set('Origin', ORIGEM_TESTE)
      .set('Cookie', cookiesSessao(res))
      .set('x-csrf-token', csrfDe(res))
      .expect(204);
    await renovarCom(r).expect(401);
  });

  it('reuso do refresh ja trocado: 401, revoga a familia inteira e grava REFRESH_REUSADO', async () => {
    const res1 = await login(app, emailBeto).expect(200);
    const r1 = refreshDe(res1);
    const res2 = await renovarCom(r1).expect(204);
    const r2 = refreshDe(res2);
    await renovarCom(r1).expect(401);
    // A geracao nova (r2) da mesma familia morreu junto.
    await renovarCom(r2).expect(401);
    const auditoria = await tenant.run(
      escritorioA,
      (tx) =>
        tx.auditoria.findMany({
          where: { acao: 'REFRESH_REUSADO', usuarioId: beto.id },
        }),
      { usuarioId: beto.id },
    );
    expect(auditoria.length).toBeGreaterThanOrEqual(1);
    expect(auditoria[0].alvo).toMatch(/^Sessao:/);
  });

  it('duas renovacoes simultaneas com o mesmo refresh: exatamente uma 204 e a outra 401', async () => {
    const res = await login(app, outro.email ? emailOutro : emailOutro).expect(
      200,
    );
    const r = refreshDe(res);
    const [a, b] = await Promise.all([renovarCom(r), renovarCom(r)]);
    expect([a.status, b.status].sort()).toEqual([204, 401]);
  });
});

describe('sair e sair-de-todos', () => {
  it('sair revoga a sessao atual: o acesso antigo deixa de valer e os cookies sao apagados', async () => {
    const res = await login(app, emailAna).expect(200);
    await request(app.getHttpServer())
      .get('/auth/eu')
      .set('Cookie', cookiesSessao(res))
      .expect(200);
    const saida = await request(app.getHttpServer())
      .post('/auth/sair')
      .set('Origin', ORIGEM_TESTE)
      .set('Cookie', cookiesSessao(res))
      .set('x-csrf-token', csrfDe(res))
      .expect(204);
    const apagados = Object.values(atributos(saida)).map((c) => c.valor);
    expect(apagados.every((v) => v === '')).toBe(true);
    await request(app.getHttpServer())
      .get('/auth/eu')
      .set('Cookie', cookiesSessao(res))
      .expect(401);
  });

  it('sair-de-todos revoga todas as sessoes do usuario, e so dele (outro usuario e outro escritorio intactos)', async () => {
    const aparelho1 = await login(app, emailBeto).expect(200);
    const aparelho2 = await login(app, emailBeto).expect(200);
    const colega = await login(app, emailOutro).expect(200);
    const deOutroEscritorio = await login(app, emailFora).expect(200);

    await request(app.getHttpServer())
      .post('/auth/sair-de-todos')
      .set('Origin', ORIGEM_TESTE)
      .set('Cookie', cookiesSessao(aparelho1))
      .set('x-csrf-token', csrfDe(aparelho1))
      .expect(204);

    await request(app.getHttpServer())
      .get('/auth/eu')
      .set('Cookie', cookiesSessao(aparelho1))
      .expect(401);
    await request(app.getHttpServer())
      .get('/auth/eu')
      .set('Cookie', cookiesSessao(aparelho2))
      .expect(401);
    await request(app.getHttpServer())
      .get('/auth/eu')
      .set('Cookie', cookiesSessao(colega))
      .expect(200);
    await request(app.getHttpServer())
      .get('/auth/eu')
      .set('Cookie', cookiesSessao(deOutroEscritorio))
      .expect(200);

    const ativasDoColega = (await sessoesDe(escritorioA, outro.id)).filter(
      (s) => !s.revogadaEm,
    );
    expect(ativasDoColega.length).toBeGreaterThanOrEqual(1);
    const ativasDeFora = (await sessoesDe(escritorioB, fora.id)).filter(
      (s) => !s.revogadaEm,
    );
    expect(ativasDeFora.length).toBeGreaterThanOrEqual(1);
  });
});

describe('CSRF e Origin nas rotas autenticadas', () => {
  it('POST autenticado sem x-csrf-token: 403', async () => {
    const res = await login(app, emailAna).expect(200);
    await request(app.getHttpServer())
      .post('/auth/sair')
      .set('Origin', ORIGEM_TESTE)
      .set('Cookie', cookiesSessao(res))
      .expect(403);
  });

  it('POST autenticado com x-csrf-token diferente do cookie: 403', async () => {
    const res = await login(app, emailAna).expect(200);
    await request(app.getHttpServer())
      .post('/auth/sair')
      .set('Origin', ORIGEM_TESTE)
      .set('Cookie', cookiesSessao(res))
      .set('x-csrf-token', 'B'.repeat(43))
      .expect(403);
  });

  it('POST autenticado com Origin de fora da lista: 403', async () => {
    const res = await login(app, emailAna).expect(200);
    await request(app.getHttpServer())
      .post('/auth/sair')
      .set('Origin', 'https://evil.com')
      .set('Cookie', cookiesSessao(res))
      .set('x-csrf-token', csrfDe(res))
      .expect(403);
  });

  it('POST autenticado sem Origin: 403', async () => {
    const res = await login(app, emailAna).expect(200);
    await request(app.getHttpServer())
      .post('/auth/sair')
      .set('Cookie', cookiesSessao(res))
      .set('x-csrf-token', csrfDe(res))
      .expect(403);
  });

  it('POST autenticado com Origin "null": 403', async () => {
    const res = await login(app, emailAna).expect(200);
    await request(app.getHttpServer())
      .post('/auth/sair')
      .set('Origin', 'null')
      .set('Cookie', cookiesSessao(res))
      .set('x-csrf-token', csrfDe(res))
      .expect(403);
  });

  it('GET autenticado nao exige CSRF', async () => {
    const res = await login(app, emailAna).expect(200);
    await request(app.getHttpServer())
      .get('/auth/eu')
      .set('Cookie', cookiesSessao(res))
      .expect(200);
  });

  it('login com Origin de fora: 403; renovar com Origin de fora: 403; sem Origin: 403', async () => {
    await request(app.getHttpServer())
      .post('/auth/login')
      .set('Origin', ORIGEM_TESTE)
      .set('Origin', 'https://evil.com')
      .send({ email: emailAna, senha: 'qualquer-senha' })
      .expect(403);
    const res = await login(app, emailAna).expect(200);
    await renovarCom(refreshDe(res), 'https://evil.com').expect(403);
    await request(app.getHttpServer())
      .post('/auth/renovar')
      .set('Cookie', `praxis_rh_refresh=${refreshDe(res)}`)
      .expect(403);
  });

  it('sair com x-csrf-token igual ao cookie e Origin certa: 204 (controle dos testes acima)', async () => {
    const res = await login(app, emailAna).expect(200);
    await request(app.getHttpServer())
      .post('/auth/sair')
      .set('Origin', ORIGEM_TESTE)
      .set('Cookie', cookiesSessao(res))
      .set('x-csrf-token', csrfDe(res))
      .expect(204);
  });
});

describe('token com sessao alheia', () => {
  it('JWT assinado com sessaoId de OUTRO usuario: 401 (a consulta exige o usuario da sessao)', async () => {
    const deBeto = await login(app, emailBeto).expect(200);
    const payload = JSON.parse(
      Buffer.from(
        cookieDe(deBeto).split('=')[1].split('.')[1],
        'base64url',
      ).toString(),
    ) as { sessaoId: string };
    const sessaoDeBeto = payload.sessaoId;
    const token = app
      .get(JwtService, { strict: false })
      .sign({ sub: ana.id, escritorioId: escritorioA, sessaoId: sessaoDeBeto });
    await request(app.getHttpServer())
      .get('/auth/eu')
      .set('Cookie', `praxis_rh_acesso=${token}`)
      .expect(401);
  });
});
