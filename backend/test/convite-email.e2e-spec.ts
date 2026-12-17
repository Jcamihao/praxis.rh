import { randomUUID } from 'node:crypto';
import { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { gravarConvite } from '../src/convite/grava-convite';
import { executar as executarCriar } from '../src/ferramentas/criar-escritorio';
import { executar as executarReenvio } from '../src/ferramentas/reenviar-convite';
import {
  ErroEnvioFatal,
  ErroTransporteDesligado,
  type EnvioRequest,
  type TransporteEmail,
} from '../src/mensageria/transporte';
import { apagarEscritorios, comoOwner } from './acesso-owner';
import {
  criarApp,
  criarEscritorio,
  criarUsuario,
  cookiesSessao,
  csrfDe,
  login,
  ORIGEM_TESTE,
  prisma,
} from './auth-fixtures';

const SENHA_NOVA = 'girassol-verde-42-janela';
const DOMINIO = '@reenvio.test';
const URL_APP = 'https://rh.reenvio.test';
const TOKEN_NO_LINK = /\/convite\/([\w-]+)/;

// Transporte falso: guarda os envios e simula desligado ou falha.
class TransporteFalso implements TransporteEmail {
  envios: EnvioRequest[] = [];
  modo: 'ok' | 'desligado' | 'falha' = 'ok';

  enviar(p: EnvioRequest): Promise<void> {
    if (this.modo === 'desligado') {
      return Promise.reject(new ErroTransporteDesligado());
    }
    if (this.modo === 'falha') {
      return Promise.reject(new ErroEnvioFatal('falha simulada'));
    }
    this.envios.push(p);
    return Promise.resolve();
  }
}

const tokenDoEnvio = (p: EnvioRequest | undefined): string =>
  TOKEN_NO_LINK.exec(p?.texto ?? '')?.[1] ?? '';

const escritoriosCriados: string[] = [];
const transporte = new TransporteFalso();

async function criarPendente(escritorioId: string) {
  const id = randomUUID();
  const email = `p-${id.slice(0, 8)}${DOMINIO}`;
  await comoOwner(
    (tx) =>
      tx.usuario.create({
        data: {
          id,
          escritorioId,
          nome: 'Pendente Teste',
          email,
          senhaHash: 'nao-usada',
          papel: 'ANALISTA',
          ativo: false,
        },
      }),
    escritorioId,
  );
  return { id, email };
}

async function convitesDo(escritorioId: string, usuarioId: string) {
  return comoOwner(
    (tx) =>
      tx.conviteUsuario.findMany({
        where: { escritorioId, usuarioId },
        select: { id: true, usadoEm: true, revogadoEm: true },
      }),
    escritorioId,
  );
}

async function sessaoDe(app: NestExpressApplication, email: string) {
  const res = await login(app, email);
  expect(res.status).toBe(200);
  return { cookie: cookiesSessao(res), csrf: csrfDe(res) };
}

const reenviar = (
  app: NestExpressApplication,
  sessao: { cookie: string; csrf: string } | null,
  usuarioId: string,
) => {
  const req = request(app.getHttpServer())
    .post(`/convites/${usuarioId}/reenviar`)
    .set('Origin', ORIGEM_TESTE);
  if (!sessao) return req;
  return req.set('Cookie', sessao.cookie).set('x-csrf-token', sessao.csrf);
};

const aceitar = (app: NestExpressApplication, token: string, senha: string) =>
  request(app.getHttpServer())
    .post('/publico/convite/aceitar')
    .set('Origin', ORIGEM_TESTE)
    .send({ token, senha });

describe('reenvio de convite e envio na criacao (fatia 2)', () => {
  let app: NestExpressApplication;

  beforeAll(async () => {
    app = await criarApp(undefined, transporte);
  });

  beforeEach(() => {
    transporte.envios = [];
    transporte.modo = 'ok';
  });

  afterAll(async () => {
    await app.close();
    await apagarEscritorios(escritoriosCriados);
    await prisma.$disconnect();
  });

  async function cenario() {
    const escritorioId = await criarEscritorio('Escritorio Reenvio');
    escritoriosCriados.push(escritorioId);
    const admin = await criarUsuario(escritorioId, {
      nome: 'Admin Reenvio',
      email: `adm-${randomUUID().slice(0, 8)}${DOMINIO}`,
      papel: 'ADMIN',
    });
    const analista = await criarUsuario(escritorioId, {
      nome: 'Analista Reenvio',
      email: `ana-${randomUUID().slice(0, 8)}${DOMINIO}`,
      papel: 'ANALISTA',
    });
    const pendente = await criarPendente(escritorioId);
    return { escritorioId, admin, analista, pendente };
  }

  it('ADMIN reenvia: 202 so com estado; o link novo aceita e o anterior nao', async () => {
    const { escritorioId, admin, pendente } = await cenario();
    const anterior = await comoOwner(
      (tx) =>
        gravarConvite(tx, { escritorioId, usuarioId: pendente.id }, new Date()),
      escritorioId,
    );
    const sessao = await sessaoDe(app, admin.email);

    const res = await reenviar(app, sessao, pendente.id);
    expect(res.status).toBe(202);
    expect(res.body).toEqual({ estado: 'ENVIADO' });
    expect(res.headers['cache-control']).toBe('no-store');
    expect(JSON.stringify(res.body)).not.toMatch(/convite|token/);

    expect(transporte.envios).toHaveLength(1);
    expect(transporte.envios[0].para).toBe(pendente.email);
    const novo = tokenDoEnvio(transporte.envios[0]);
    expect(novo).not.toBe('');
    expect((await aceitar(app, anterior.token, SENHA_NOVA)).status).toBe(400);
    expect((await aceitar(app, novo, SENHA_NOVA)).status).toBe(204);
  });

  it('limite: 3 envios por hora; a 4a tentativa e 429 e nao emite', async () => {
    const { escritorioId, admin, pendente } = await cenario();
    const sessao = await sessaoDe(app, admin.email);
    for (let i = 0; i < 3; i++) {
      expect((await reenviar(app, sessao, pendente.id)).status).toBe(202);
    }
    const quarta = await reenviar(app, sessao, pendente.id);
    expect(quarta.status).toBe(429);
    expect(transporte.envios).toHaveLength(3);
    expect(await convitesDo(escritorioId, pendente.id)).toHaveLength(3);
  });

  it('5 reenvios simultaneos: no maximo 3 convites e exatamente 1 vigente', async () => {
    const { escritorioId, admin, pendente } = await cenario();
    const sessao = await sessaoDe(app, admin.email);
    await Promise.all(
      Array.from({ length: 5 }, () => reenviar(app, sessao, pendente.id)),
    );
    const convites = await convitesDo(escritorioId, pendente.id);
    expect(convites.length).toBeLessThanOrEqual(3);
    const vigentes = convites.filter((c) => !c.usadoEm && !c.revogadoEm);
    expect(vigentes).toHaveLength(1);
  });

  it('ANALISTA: 403; sem cookie: 401', async () => {
    const { analista, pendente } = await cenario();
    const sessao = await sessaoDe(app, analista.email);
    expect((await reenviar(app, sessao, pendente.id)).status).toBe(403);
    expect((await reenviar(app, null, pendente.id)).status).toBe(401);
  });

  it('usuario ativo, inexistente ou de outro escritorio: 404 com o mesmo corpo', async () => {
    const { admin, analista } = await cenario();
    const outro = await cenario();
    const sessao = await sessaoDe(app, admin.email);
    const ativo = await reenviar(app, sessao, analista.id);
    const alheio = await reenviar(app, sessao, outro.pendente.id);
    const inexistente = await reenviar(app, sessao, randomUUID());
    expect(ativo.status).toBe(404);
    expect(alheio.status).toBe(404);
    expect(inexistente.status).toBe(404);
    expect(ativo.body).toEqual(alheio.body);
    expect(ativo.body).toEqual(inexistente.body);
    expect(transporte.envios).toHaveLength(0);
  });

  it('transporte desligado: 202 com DESLIGADO e o convite novo continua valido', async () => {
    const { escritorioId, admin, pendente } = await cenario();
    transporte.modo = 'desligado';
    const sessao = await sessaoDe(app, admin.email);
    const res = await reenviar(app, sessao, pendente.id);
    expect(res.status).toBe(202);
    expect(res.body).toEqual({ estado: 'DESLIGADO' });
    expect(await convitesDo(escritorioId, pendente.id)).toHaveLength(1);
  });

  it('nenhuma linha vai para a fila de mensagens', async () => {
    const { escritorioId, admin, pendente } = await cenario();
    const sessao = await sessaoDe(app, admin.email);
    await reenviar(app, sessao, pendente.id);
    const filas = await comoOwner(
      (tx) => tx.mensagemEmail.count({ where: { escritorioId } }),
      escritorioId,
    );
    expect(filas).toBe(0);
  });

  it('auditoria: autor do convite = admin e ENVIOU_CONVITE gravado', async () => {
    const { escritorioId, admin, pendente } = await cenario();
    const sessao = await sessaoDe(app, admin.email);
    await reenviar(app, sessao, pendente.id);
    const trilha = await comoOwner(
      (tx) =>
        tx.auditoria.findMany({
          where: {
            escritorioId,
            acao: { in: ['EMITIU_CONVITE', 'ENVIOU_CONVITE'] },
          },
          select: { acao: true, usuarioId: true },
        }),
      escritorioId,
    );
    expect(trilha).toEqual(
      expect.arrayContaining([
        { acao: 'EMITIU_CONVITE', usuarioId: admin.id },
        { acao: 'ENVIOU_CONVITE', usuarioId: admin.id },
      ]),
    );
  });

  it('terminal: criar --enviar com envio falho mantem a conta e imprime email=FALHA', async () => {
    const email = `term-${randomUUID().slice(0, 8)}${DOMINIO}`;
    const falho = new TransporteFalso();
    falho.modo = 'falha';
    const env = {
      DATABASE_URL_OWNER: process.env.DATABASE_URL_OWNER,
      PRAXIS_RH_URL_APP: URL_APP,
    };
    const criado = await executarCriar(
      [
        '--nome',
        'Escritorio Terminal',
        '--email',
        email,
        '--nome-admin',
        'Ana Term',
        '--enviar',
      ],
      env,
      falho,
    );
    escritoriosCriados.push(criado.escritorioId);
    expect(criado.envio).toBe('FALHA');
    const conta = await comoOwner(
      (tx) =>
        tx.usuario.findFirst({ where: { email }, select: { ativo: true } }),
      criado.escritorioId,
    );
    expect(conta).toEqual({ ativo: false });
  });

  it('terminal: escritorio:convite --enviar emite e manda o link', async () => {
    const { escritorioId, pendente } = await cenario();
    const env = {
      DATABASE_URL_OWNER: process.env.DATABASE_URL_OWNER,
      PRAXIS_RH_URL_APP: URL_APP,
    };
    const resultado = await executarReenvio(
      ['--escritorio', escritorioId, '--email', pendente.email, '--enviar'],
      env,
      transporte,
    );
    expect(resultado.envio).toBe('ENVIADO');
    expect(transporte.envios).toHaveLength(1);
    expect(resultado.link).toMatch(/\/convite\/[\w-]+$/);
  });
});

describe('limite de 3 por hora: fronteira de 60 minutos (relogio injetado)', () => {
  const HORA_MS = 60 * 60 * 1000;
  let agora = new Date();
  let app: NestExpressApplication;
  const criados: string[] = [];

  beforeAll(async () => {
    app = await criarApp(() => agora, transporte);
  });

  beforeEach(() => {
    transporte.envios = [];
    transporte.modo = 'ok';
  });

  afterAll(async () => {
    await app.close();
    await apagarEscritorios(criados);
  });

  it('convite criado ha exatamente 60 min ainda conta; 1 ms depois sai da janela', async () => {
    const escritorioId = await criarEscritorio('Escritorio Fronteira');
    criados.push(escritorioId);
    const admin = await criarUsuario(escritorioId, {
      nome: 'Admin Fronteira',
      email: `adm-${randomUUID().slice(0, 8)}${DOMINIO}`,
      papel: 'ADMIN',
    });
    const pendente = await criarPendente(escritorioId);
    const sessao = await sessaoDe(app, admin.email);
    const inicio = new Date(agora.getTime() - HORA_MS);
    for (let i = 0; i < 3; i++) {
      await comoOwner(
        (tx) =>
          gravarConvite(tx, { escritorioId, usuarioId: pendente.id }, inicio),
        escritorioId,
      );
    }

    expect((await reenviar(app, sessao, pendente.id)).status).toBe(429);
    expect(await convitesDo(escritorioId, pendente.id)).toHaveLength(3);

    agora = new Date(agora.getTime() + 1);
    expect((await reenviar(app, sessao, pendente.id)).status).toBe(202);
    expect(await convitesDo(escritorioId, pendente.id)).toHaveLength(4);
  });
});
