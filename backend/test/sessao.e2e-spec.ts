import { randomBytes, randomUUID } from 'node:crypto';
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

// Os 3 cookies voltam vazios, com validade no passado e o mesmo Path de quando foram criados.
// (Sem exigir os 3 nomes, "apagou tudo" passaria no vazio quando nenhum Set-Cookie vem.)
function expectCookiesApagados(res: { headers: Record<string, unknown> }) {
  const c = atributos(res);
  expect(Object.keys(c).sort()).toEqual([
    'praxis_rh_acesso',
    'praxis_rh_csrf',
    'praxis_rh_refresh',
  ]);
  for (const { valor, attrs } of Object.values(c)) {
    expect(valor).toBe('');
    expect(attrs.some((a) => a.startsWith('expires=thu, 01 jan 1970'))).toBe(
      true,
    );
  }
  expect(c.praxis_rh_refresh.attrs).toContain('path=/auth');
  expect(c.praxis_rh_acesso.attrs).toContain('path=/');
  expect(c.praxis_rh_csrf.attrs).toContain('path=/');
}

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

// A linha da geracao atual de um refresh, achada pelo hash (nunca "a ultima por criadoEm": o relogio
// do container pode andar para tras e embaralhar a ordem).
async function linhaDoRefresh(
  escritorioId: string,
  usuarioId: string,
  refresh: string,
) {
  const linha = (await sessoesDe(escritorioId, usuarioId)).find(
    (s) => s.hashRefresh === sha256(refresh),
  );
  if (!linha) throw new Error('linha da sessao nao encontrada');
  return linha;
}

// Linha de Sessao ja vencida, inserida pelo dono. Devolve o id e o refresh cru correspondente.
async function sessaoVencida(escritorioId: string, usuarioId: string) {
  const refresh = randomBytes(32).toString('base64url');
  const id = randomUUID();
  await comoOwner(
    (tx) =>
      tx.sessao.create({
        data: {
          id,
          escritorioId,
          usuarioId,
          familia: randomUUID(),
          hashRefresh: sha256(refresh),
          // Vencida por uma hora: o relogio do container do banco anda alguns segundos
          // atras do da maquina, e um prazo 1 s no passado ainda valeria la.
          expiraEm: new Date(Date.now() - 60 * 60 * 1000),
        },
      }),
    escritorioId,
  );
  return { id, refresh };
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
    expect(res2.headers['cache-control']).toBe('no-store');
    await renovarCom(r1).expect(401);
  });

  it('a rotacao herda o prazo da familia (7 dias a partir do login, sem estender)', async () => {
    const res1 = await login(app, emailAna).expect(200);
    const res2 = await renovarCom(refreshDe(res1)).expect(204);
    const res3 = await renovarCom(refreshDe(res2)).expect(204);
    const primeira = await linhaDoRefresh(escritorioA, ana.id, refreshDe(res1));
    const linhas = (await sessoesDe(escritorioA, ana.id)).filter(
      (s) => s.familia === primeira.familia,
    );
    expect(linhas).toHaveLength(3);
    for (const l of linhas) {
      expect(l.expiraEm.getTime()).toBe(primeira.expiraEm.getTime());
    }
    const resta = primeira.expiraEm.getTime() - Date.now();
    expect(resta).toBeGreaterThan(7 * 24 * 3600_000 - 60_000);
    // Folga de 10 min no teto: o relogio do container ja andou para tras alguns segundos.
    expect(resta).toBeLessThanOrEqual(7 * 24 * 3600_000 + 600_000);
    expect(refreshDe(res3)).toMatch(/^[A-Za-z0-9_-]{43}$/);
  });

  it('refresh de outro escritorio renova no escritorio dele (dono vem da linha, nunca do cliente)', async () => {
    const res1 = await login(app, emailFora).expect(200);
    const res2 = await renovarCom(refreshDe(res1)).expect(204);
    const eu = await request(app.getHttpServer())
      .get('/auth/eu')
      .set('Cookie', cookiesSessao(res2))
      .expect(200);
    expect(eu.body).toMatchObject({
      email: emailFora,
      escritorio: { id: escritorioB },
    });
  });

  it('sem cookie de refresh, refresh invalido ou so em header/corpo: 401 (nunca 500)', async () => {
    const res = await login(app, emailAna).expect(200);
    const r = refreshDe(res);
    const post = () =>
      request(app.getHttpServer())
        .post('/auth/renovar')
        .set('Origin', ORIGEM_TESTE);
    await post().expect(401);
    await post().set('Cookie', 'praxis_rh_refresh=curto').expect(401);
    await post()
      .set('Cookie', `praxis_rh_refresh=${'A'.repeat(43)}`)
      .expect(401);
    // O refresh so vale no cookie: header ou corpo nao servem.
    await post().set('x-refresh', r).expect(401);
    await post().set('Authorization', `Bearer ${r}`).expect(401);
    await post().send({ refresh: r }).expect(401);
    // O refresh verdadeiro continua valendo (nada acima gastou a geracao).
    await renovarCom(r).expect(204);
  });

  it('usuario desativado depois do login: renovar devolve 401', async () => {
    const email = `des-ses${sufixo}@escritorio.com`;
    const des = await criarUsuario(escritorioA, { nome: 'Des', email });
    const res = await login(app, email).expect(200);
    await comoOwner(
      (tx) =>
        tx.usuario.update({ where: { id: des.id }, data: { ativo: false } }),
      escritorioA,
    );
    await renovarCom(refreshDe(res)).expect(401);
  });

  it('renovacao espera a linha travada por outra transacao e depois ve a geracao ja usada (401)', async () => {
    // Deterministico (sem depender de corrida): outra transacao segura a linha com FOR UPDATE,
    // marca usadoEm e solta. A renovacao tem de esperar e cair no reuso, nunca emitir um refresh novo.
    const res = await login(app, emailOutro).expect(200);
    const r = refreshDe(res);
    let soltar!: () => void;
    const segurar = new Promise<void>((ok) => (soltar = ok));
    let travou!: () => void;
    const aviso = new Promise<void>((ok) => (travou = ok));
    const outraTx = tenant.run(
      escritorioA,
      async (tx) => {
        await tx.$queryRaw`SELECT "id" FROM "Sessao" WHERE "hashRefresh" = ${sha256(r)} FOR UPDATE`;
        travou();
        await segurar;
        await tx.sessao.updateMany({
          where: { hashRefresh: sha256(r) },
          data: { usadoEm: new Date() },
        });
      },
      { usuarioId: outro.id },
    );
    await aviso;
    let resolvida = false;
    const pedido = renovarCom(r).then((x) => {
      resolvida = true;
      return x;
    });
    await new Promise((ok) => setTimeout(ok, 500));
    expect(resolvida).toBe(false);
    soltar();
    await outraTx;
    expect((await pedido).status).toBe(401);
  });

  it('refresh expirado: 401', async () => {
    // Linha ja vencida inserida pelo dono (expiraEm e imutavel para o app e para o dono).
    const { refresh } = await sessaoVencida(escritorioA, ana.id);
    await renovarCom(refresh).expect(401);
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
    const res = await login(app, emailOutro).expect(200);
    const r = refreshDe(res);
    const [a, b] = await Promise.all([renovarCom(r), renovarCom(r)]);
    expect([a.status, b.status].sort()).toEqual([204, 401]);
    // Regra atual (igual ao psi): a corrida perdida conta como reuso e mata a familia inteira,
    // inclusive a geracao que ganhou. Fixa o comportamento: mudar isso tem de ser decisao deliberada.
    const vencedor = a.status === 204 ? a : b;
    const familia = (await sessoesDe(escritorioA, outro.id)).filter(
      (s) => s.hashRefresh === sha256(r),
    )[0].familia;
    const geracoes = (await sessoesDe(escritorioA, outro.id)).filter(
      (s) => s.familia === familia,
    );
    expect(geracoes).toHaveLength(2);
    expect(geracoes.every((s) => s.revogadaEm !== null)).toBe(true);
    await request(app.getHttpServer())
      .get('/auth/eu')
      .set('Cookie', cookiesSessao(vencedor))
      .expect(401);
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
    expectCookiesApagados(saida);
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

    const saida = await request(app.getHttpServer())
      .post('/auth/sair-de-todos')
      .set('Origin', ORIGEM_TESTE)
      .set('Cookie', cookiesSessao(aparelho1))
      .set('x-csrf-token', csrfDe(aparelho1))
      .expect(204);
    expectCookiesApagados(saida);
    expect(saida.headers['cache-control']).toBe('no-store');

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

describe('sessao expirada ou usuario desativado derruba o acesso (JWT ainda valido)', () => {
  it('expiraEm no passado: a requisicao seguinte recebe 401', async () => {
    const res = await login(app, emailAna).expect(200);
    await request(app.getHttpServer())
      .get('/auth/eu')
      .set('Cookie', cookiesSessao(res))
      .expect(200);
    // Acesso com sessaoId de uma linha ja vencida (inserida pelo dono): o guard recusa.
    const { id } = await sessaoVencida(escritorioA, ana.id);
    const token = app
      .get(JwtService, { strict: false })
      .sign({ sub: ana.id, escritorioId: escritorioA, sessaoId: id });
    await request(app.getHttpServer())
      .get('/auth/eu')
      .set('Cookie', `praxis_rh_acesso=${token}`)
      .expect(401);
    await request(app.getHttpServer())
      .get('/auth/eu')
      .set('Cookie', cookiesSessao(res))
      .expect(200);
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
