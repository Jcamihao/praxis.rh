import { randomUUID } from 'node:crypto';
import { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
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
  SENHA_TESTE,
  tenant,
} from './auth-fixtures';
import type { Prisma } from '@prisma/client';
import type {
  EnvioRequest,
  TransporteEmail,
} from '../src/mensageria/transporte';

const SENHA_NOVA = 'girassol-verde-42-janela';
const MENSAGEM_UNICA = 'convite invalido ou expirado';
const TOKEN_NO_LINK = /\/convite\/([\w-]+)/;

// Transporte falso: guarda os envios (o token aparece so no texto, para o teste aceitar o convite).
class TransporteEspiao implements TransporteEmail {
  envios: EnvioRequest[] = [];
  enviar(p: EnvioRequest): Promise<void> {
    this.envios.push(p);
    return Promise.resolve();
  }
}

const tokenDoEnvio = (p: EnvioRequest | undefined): string =>
  TOKEN_NO_LINK.exec(p?.texto ?? '')?.[1] ?? '';

type Sessao = { cookie: string; csrf: string };
const escritoriosCriados: string[] = [];
const transporte = new TransporteEspiao();
let app: NestExpressApplication;

const dominio = () => `${randomUUID().slice(0, 8)}@usuarios.test`;

async function novoEscritorio(): Promise<{
  escritorioId: string;
  admin: Sessao;
  adminId: string;
}> {
  const escritorioId = await criarEscritorio(
    `Escritorio ${randomUUID().slice(0, 6)}`,
  );
  escritoriosCriados.push(escritorioId);
  const admin = await criarUsuario(escritorioId, {
    nome: 'Admin',
    email: dominio(),
    papel: 'ADMIN',
  });
  const sessao = await sessaoDe(admin.email);
  return { escritorioId, admin: sessao, adminId: admin.id };
}

async function sessaoDe(email: string): Promise<Sessao> {
  const res = await login(app, email);
  expect(res.status).toBe(200);
  return { cookie: cookiesSessao(res), csrf: csrfDe(res) };
}

const comSessao = <T extends request.Test>(req: T, sessao: Sessao): T =>
  req
    .set('Origin', ORIGEM_TESTE)
    .set('Cookie', sessao.cookie)
    .set('x-csrf-token', sessao.csrf);

// Corpo JSON tipado da resposta (supertest devolve any).
type Corpo = { id?: string; estado?: string; message?: string; email?: string };
const corpoDe = (res: { body: unknown }): Corpo => res.body as Corpo;
const listaDe = (res: { body: unknown }): (Corpo & { id: string })[] =>
  res.body as (Corpo & { id: string })[];

const listar = (sessao: Sessao) =>
  comSessao(request(app.getHttpServer()).get('/usuarios'), sessao);
const criar = (sessao: Sessao, corpo: object) =>
  comSessao(request(app.getHttpServer()).post('/usuarios'), sessao).send(corpo);
const alterar = (sessao: Sessao, id: string, corpo: object) =>
  comSessao(request(app.getHttpServer()).patch(`/usuarios/${id}`), sessao).send(
    corpo,
  );
const aceitar = (token: string) =>
  request(app.getHttpServer())
    .post('/publico/convite/aceitar')
    .set('Origin', ORIGEM_TESTE)
    .send({ token, senha: SENHA_NOVA });

async function trilhaDo(escritorioId: string) {
  return comoOwner(
    (tx) =>
      tx.auditoria.findMany({
        where: { escritorioId },
        select: { acao: true, alvo: true },
      }),
    escritorioId,
  );
}

const adminsAtivos = (escritorioId: string) =>
  comoOwner(
    (tx) =>
      tx.usuario.count({
        where: { escritorioId, papel: 'ADMIN', ativo: true },
      }),
    escritorioId,
  );

// Segura a trava de usuarios do escritorio numa transacao, dispara o pedido (que tem de esperar),
// muda o banco enquanto ele espera e solta a trava. Prova que o pedido espera e que decide DEPOIS.
async function pedidoEsperandoATrava(
  escritorioId: string,
  disparar: () => PromiseLike<request.Response>,
  mudarEnquantoEspera: (tx: Prisma.TransactionClient) => Promise<void>,
): Promise<{ resposta: request.Response; terminouAntes: boolean }> {
  let terminou = false;
  let terminouAntes = false;
  let pedido: Promise<request.Response> | undefined;
  await comoOwner(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`${escritorioId}:usuarios`}, 0))`;
    pedido = Promise.resolve(disparar()).then((r) => {
      terminou = true;
      return r;
    });
    await new Promise((ok) => setTimeout(ok, 700));
    terminouAntes = terminou;
    await mudarEnquantoEspera(tx);
  }, escritorioId);
  return { resposta: await pedido!, terminouAntes };
}

async function criarPendenteViaApi(sessao: Sessao, email: string) {
  const res = await criar(sessao, {
    nome: 'Pendente Teste',
    email,
    papel: 'ANALISTA',
  });
  expect(res.status).toBe(201);
  return res.body as { id: string; estado: string; email: string };
}

beforeAll(async () => {
  app = await criarApp(undefined, transporte);
});

afterAll(async () => {
  await app.close();
  await apagarEscritorios(escritoriosCriados);
  await prisma.$disconnect();
});

describe('usuarios pelo ADMIN (fatia 3a)', () => {
  it('GET lista so o proprio escritorio, sem senhaHash, com no-store', async () => {
    const a = await novoEscritorio();
    const b = await novoEscritorio();
    const res = await listar(a.admin);
    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toBe('no-store');
    const ids = (res.body as { id: string }[]).map((u) => u.id);
    expect(ids).toContain(a.adminId);
    expect(ids).not.toContain(b.adminId);
    expect(JSON.stringify(res.body)).not.toContain('senhaHash');
  });

  it('ANALISTA recebe 403 nas tres rotas; sem cookie recebe 401', async () => {
    const e = await novoEscritorio();
    const analista = await criarUsuario(e.escritorioId, {
      nome: 'Ana',
      email: dominio(),
      papel: 'ANALISTA',
    });
    const sessao = await sessaoDe(analista.email);
    expect((await listar(sessao)).status).toBe(403);
    expect(
      (await criar(sessao, { nome: 'X', email: dominio(), papel: 'ANALISTA' }))
        .status,
    ).toBe(403);
    expect(
      (await alterar(sessao, e.adminId, { papel: 'ANALISTA' })).status,
    ).toBe(403);
    const semCookie = await request(app.getHttpServer())
      .get('/usuarios')
      .set('Origin', ORIGEM_TESTE);
    expect(semCookie.status).toBe(401);
  });

  it('POST cria PENDENTE, envia convite e o link aceita; depois o login passa e o usuario fica ATIVO', async () => {
    const e = await novoEscritorio();
    const email = dominio();
    transporte.envios = [];
    const res = await criar(e.admin, {
      nome: 'Nova Pessoa',
      email,
      papel: 'ANALISTA',
    });
    expect(res.status).toBe(201);
    expect(res.body).toEqual({
      id: expect.any(String) as string,
      estado: 'PENDENTE',
      email: 'ENVIADO',
    });
    expect(JSON.stringify(res.body)).not.toMatch(/token|senhaHash|hash/i);

    const envio = transporte.envios.find((p) => p.para === email);
    expect(envio).toBeDefined();
    expect((await login(app, email)).status).toBe(401);
    expect((await aceitar(tokenDoEnvio(envio))).status).toBe(204);
    expect((await login(app, email, SENHA_NOVA)).status).toBe(200);

    const lista = (await listar(e.admin)).body as {
      id: string;
      estado: string;
    }[];
    expect(lista.find((u) => u.id === corpoDe(res).id)?.estado).toBe('ATIVO');
  });

  it('POST: e-mail ja cadastrado (mesmo escritorio ou outro) recebe a mesma 409', async () => {
    const e = await novoEscritorio();
    const outro = await novoEscritorio();
    const emailOutro = listaDe(await listar(outro.admin))[0].email ?? '';
    const mesmo = await criar(e.admin, {
      nome: 'X',
      email: emailOutro,
      papel: 'ANALISTA',
    });
    const doMesmo = await criar(e.admin, {
      nome: 'X',
      email: emailOutro.toUpperCase(),
      papel: 'ANALISTA',
    });
    expect(mesmo.status).toBe(409);
    expect(doMesmo.status).toBe(409);
    expect(corpoDe(mesmo).message).toBe('e-mail ja cadastrado');
  });

  it('POST rejeita propriedade extra e e-mail invalido', async () => {
    const e = await novoEscritorio();
    expect(
      (
        await criar(e.admin, {
          nome: 'X',
          email: dominio(),
          papel: 'ANALISTA',
          escritorioId: randomUUID(),
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await criar(e.admin, {
          nome: 'X',
          email: 'nao-email',
          papel: 'ANALISTA',
        })
      ).status,
    ).toBe(400);
  });

  it('POST: o limite de 20 criados por hora no escritorio devolve 429', async () => {
    const e = await novoEscritorio();
    await comoOwner(async (tx) => {
      for (let i = 0; i < 20; i++) {
        await tx.usuario.create({
          data: {
            escritorioId: e.escritorioId,
            nome: `Seed ${i}`,
            email: dominio(),
            senhaHash: 'x',
            ativo: false,
          },
        });
      }
    }, e.escritorioId);
    const res = await criar(e.admin, {
      nome: 'Vigesimo Primeiro',
      email: dominio(),
      papel: 'ANALISTA',
    });
    expect(res.status).toBe(429);
  });

  it('PATCH promover ANALISTA a ADMIN vale na requisicao seguinte; rebaixar tira o acesso na hora', async () => {
    const e = await novoEscritorio();
    const bob = await criarUsuario(e.escritorioId, {
      nome: 'Bob',
      email: dominio(),
      papel: 'ANALISTA',
    });
    const sessaoBob = await sessaoDe(bob.email);
    expect((await listar(sessaoBob)).status).toBe(403);
    expect((await alterar(e.admin, bob.id, { papel: 'ADMIN' })).status).toBe(
      200,
    );
    expect((await listar(sessaoBob)).status).toBe(200);
    expect((await alterar(e.admin, bob.id, { papel: 'ANALISTA' })).status).toBe(
      200,
    );
    expect((await listar(sessaoBob)).status).toBe(403);
  });

  it('PATCH: ninguem altera o proprio papel nem se desativa (403)', async () => {
    const e = await novoEscritorio();
    expect(
      (await alterar(e.admin, e.adminId, { papel: 'ANALISTA' })).status,
    ).toBe(403);
    expect((await alterar(e.admin, e.adminId, { ativo: false })).status).toBe(
      403,
    );
  });

  it('PATCH: corpo vazio, reativar e id invalido sao 400', async () => {
    const e = await novoEscritorio();
    const outro = await criarUsuario(e.escritorioId, {
      nome: 'Outro',
      email: dominio(),
      papel: 'ANALISTA',
    });
    expect((await alterar(e.admin, outro.id, {})).status).toBe(400);
    expect((await alterar(e.admin, outro.id, { ativo: true })).status).toBe(
      400,
    );
    expect((await alterar(e.admin, 'nao-uuid', { ativo: false })).status).toBe(
      400,
    );
  });

  it('PATCH: usuario de outro escritorio ou inexistente = 404 igual', async () => {
    const a = await novoEscritorio();
    const b = await novoEscritorio();
    const doOutro = await alterar(a.admin, b.adminId, { papel: 'ANALISTA' });
    const inexistente = await alterar(a.admin, randomUUID(), {
      papel: 'ANALISTA',
    });
    expect(doOutro.status).toBe(404);
    expect(inexistente.status).toBe(404);
    expect(corpoDe(doOutro).message).toBe(corpoDe(inexistente).message);
  });

  it('PATCH: null explicito em papel ou ativo e 400', async () => {
    const e = await novoEscritorio();
    const outro = await criarUsuario(e.escritorioId, {
      nome: 'Outro',
      email: dominio(),
      papel: 'ANALISTA',
    });
    expect((await alterar(e.admin, outro.id, { papel: null })).status).toBe(
      400,
    );
    expect((await alterar(e.admin, outro.id, { ativo: null })).status).toBe(
      400,
    );
  });

  it('PATCH concorrente de dois ADMIN (cada um rebaixa o outro): exatamente 1 sucesso e sobra exatamente 1 ADMIN ativo (8 vezes)', async () => {
    for (let rodada = 0; rodada < 8; rodada++) {
      const e = await novoEscritorio();
      const b = await criarUsuario(e.escritorioId, {
        nome: 'Bia',
        email: dominio(),
        papel: 'ADMIN',
      });
      const sessaoB = await sessaoDe(b.email);
      const [r1, r2] = await Promise.all([
        alterar(e.admin, b.id, { papel: 'ANALISTA' }),
        alterar(sessaoB, e.adminId, { papel: 'ANALISTA' }),
      ]);
      expect([r1.status, r2.status].filter((s) => s === 200)).toHaveLength(1);
      expect([r1.status, r2.status].filter((s) => s !== 200)[0]).toBe(409);
      expect(await adminsAtivos(e.escritorioId)).toBe(1);
    }
  });

  it('PATCH concorrente com 3 ADMIN em ciclo (A rebaixa B, B rebaixa C, C rebaixa A): sobra ao menos 1 ADMIN ativo (5 vezes)', async () => {
    for (let rodada = 0; rodada < 5; rodada++) {
      const e = await novoEscritorio();
      const b = await criarUsuario(e.escritorioId, {
        nome: 'Bia',
        email: dominio(),
        papel: 'ADMIN',
      });
      const c = await criarUsuario(e.escritorioId, {
        nome: 'Caio',
        email: dominio(),
        papel: 'ADMIN',
      });
      const [sb, sc] = [await sessaoDe(b.email), await sessaoDe(c.email)];
      const rs = await Promise.all([
        alterar(e.admin, b.id, { papel: 'ANALISTA' }),
        alterar(sb, c.id, { ativo: false }),
        alterar(sc, e.adminId, { papel: 'ANALISTA' }),
      ]);
      expect(rs.every((r) => [200, 403, 409].includes(r.status))).toBe(true);
      expect(rs.some((r) => r.status === 200)).toBe(true);
      expect(await adminsAtivos(e.escritorioId)).toBeGreaterThanOrEqual(1);
    }
  });

  it('PATCH espera a trava de usuarios do escritorio e conta os ADMIN so depois dela (409 se o outro ADMIN saiu na espera)', async () => {
    const e = await novoEscritorio();
    const b = await criarUsuario(e.escritorioId, {
      nome: 'Bia',
      email: dominio(),
      papel: 'ADMIN',
    });
    // PENDENTE e DESATIVADO com papel ADMIN nao contam como ADMIN ativo.
    const pendente = await criar(e.admin, {
      nome: 'Pendente Admin',
      email: dominio(),
      papel: 'ADMIN',
    });
    expect(pendente.status).toBe(201);
    const desativado = await criarUsuario(e.escritorioId, {
      nome: 'Dani',
      email: dominio(),
      papel: 'ADMIN',
    });
    expect(
      (await alterar(e.admin, desativado.id, { ativo: false })).status,
    ).toBe(200);
    const { resposta, terminouAntes } = await pedidoEsperandoATrava(
      e.escritorioId,
      () => alterar(e.admin, b.id, { papel: 'ANALISTA' }),
      async (tx) => {
        await tx.usuario.update({
          where: { id: e.adminId },
          data: { papel: 'ANALISTA' },
        });
      },
    );
    expect(terminouAntes).toBe(false);
    expect(resposta.status).toBe(409);
    expect(corpoDe(resposta).message).toBe(
      'o escritorio precisa de ao menos um administrador',
    );
    expect(await adminsAtivos(e.escritorioId)).toBe(1);
  });

  it('ator rebaixado ou desativado durante a espera da trava nao muda mais nada (403), nem PATCH nem POST', async () => {
    const e = await novoEscritorio();
    const c = await criarUsuario(e.escritorioId, {
      nome: 'Caio',
      email: dominio(),
      papel: 'ADMIN',
    });
    const alvo = await criarUsuario(e.escritorioId, {
      nome: 'Alvo',
      email: dominio(),
      papel: 'ANALISTA',
    });
    const rebaixaAtor = async (tx: Prisma.TransactionClient) => {
      await tx.usuario.update({
        where: { id: e.adminId },
        data: { papel: 'ANALISTA' },
      });
    };
    const patch = await pedidoEsperandoATrava(
      e.escritorioId,
      () => alterar(e.admin, alvo.id, { ativo: false }),
      rebaixaAtor,
    );
    expect(patch.resposta.status).toBe(403);
    const lista = await comoOwner(
      (tx) =>
        tx.usuario.findUnique({
          where: { id: alvo.id },
          select: { ativo: true, desativadoEm: true },
        }),
      e.escritorioId,
    );
    expect(lista).toEqual({ ativo: true, desativadoEm: null });

    const sessaoC = await sessaoDe(c.email);
    const antes = await comoOwner(
      (tx) => tx.usuario.count({ where: { escritorioId: e.escritorioId } }),
      e.escritorioId,
    );
    const post = await pedidoEsperandoATrava(
      e.escritorioId,
      () =>
        criar(sessaoC, { nome: 'Novo', email: dominio(), papel: 'ANALISTA' }),
      async (tx) => {
        await tx.usuario.update({
          where: { id: c.id },
          data: { ativo: false, desativadoEm: new Date() },
        });
      },
    );
    expect(post.resposta.status).toBe(403);
    const depois = await comoOwner(
      (tx) => tx.usuario.count({ where: { escritorioId: e.escritorioId } }),
      e.escritorioId,
    );
    expect(depois).toBe(antes);
  });

  it('aceitar o convite e desativar o PENDENTE ao mesmo tempo: nunca 500, e o estado final e coerente (6 vezes)', async () => {
    for (let rodada = 0; rodada < 6; rodada++) {
      const e = await novoEscritorio();
      const email = dominio();
      const criado = await criarPendenteViaApi(e.admin, email);
      const token = tokenDoEnvio(
        transporte.envios.filter((p) => p.para === email).pop(),
      );
      const [ac, de] = await Promise.all([
        aceitar(token),
        alterar(e.admin, criado.id, { ativo: false }),
      ]);
      expect(ac.status).toBeLessThan(500);
      expect(de.status).toBe(200);
      const linha = await comoOwner(
        (tx) =>
          tx.usuario.findUnique({
            where: { id: criado.id },
            select: { ativo: true, desativadoEm: true },
          }),
        e.escritorioId,
      );
      expect(linha?.desativadoEm).not.toBeNull();
      if (ac.status === 204) {
        // aceitou antes: o usuario ficou ativo, a desativacao veio depois e fechou a conta
        expect(linha?.ativo).toBe(false);
      }
      expect((await login(app, email, SENHA_NOVA)).status).toBe(401);
    }
  });

  it('convite ainda vigente de DESATIVADO nao aceita (o estado do usuario vale, nao so o convite)', async () => {
    const e = await novoEscritorio();
    const email = dominio();
    const criado = await criarPendenteViaApi(e.admin, email);
    await alterar(e.admin, criado.id, { ativo: false });
    await comoOwner(
      (tx) =>
        tx.conviteUsuario.updateMany({
          where: { usuarioId: criado.id },
          data: { revogadoEm: null },
        }),
      e.escritorioId,
    );
    const token = tokenDoEnvio(
      transporte.envios.filter((p) => p.para === email).pop(),
    );
    const res = await aceitar(token);
    expect(res.status).toBe(400);
    expect(corpoDe(res).message).toBe(MENSAGEM_UNICA);
    expect((await login(app, email, SENHA_NOVA)).status).toBe(401);
  });

  it('PATCH: papel invalido e 400', async () => {
    const e = await novoEscritorio();
    const outro = await criarUsuario(e.escritorioId, {
      nome: 'Outro',
      email: dominio(),
      papel: 'ANALISTA',
    });
    expect((await alterar(e.admin, outro.id, { papel: 'ROOT' })).status).toBe(
      400,
    );
  });

  it('reenviar convite de DESATIVADO e 404 e nao cria convite novo', async () => {
    const e = await novoEscritorio();
    const criado = await criarPendenteViaApi(e.admin, dominio());
    await alterar(e.admin, criado.id, { ativo: false });
    const antes = await comoOwner(
      (tx) => tx.conviteUsuario.count({ where: { usuarioId: criado.id } }),
      e.escritorioId,
    );
    const res = await comSessao(
      request(app.getHttpServer()).post(`/convites/${criado.id}/reenviar`),
      e.admin,
    );
    expect(res.status).toBe(404);
    const depois = await comoOwner(
      (tx) => tx.conviteUsuario.count({ where: { usuarioId: criado.id } }),
      e.escritorioId,
    );
    expect(depois).toBe(antes);
  });

  it('desativar: revoga sessoes (401 na hora), o desativado nao loga nem renova, e o convite pendente vira invalido', async () => {
    const e = await novoEscritorio();
    const pendente = await criarPendenteViaApi(e.admin, dominio());
    const ana = await criarUsuario(e.escritorioId, {
      nome: 'Ana',
      email: dominio(),
      papel: 'ANALISTA',
    });
    const sessaoAna = await sessaoDe(ana.email);
    const renovaAntes = await request(app.getHttpServer())
      .post('/auth/renovar')
      .set('Origin', ORIGEM_TESTE)
      .set('Cookie', sessaoAna.cookie);
    expect(renovaAntes.status).toBe(204);
    const antes = await listar(sessaoAna);
    expect(antes.status).toBe(403);

    const desativa = await alterar(e.admin, ana.id, { ativo: false });
    expect(desativa.status).toBe(200);
    expect(corpoDe(desativa).estado).toBe('DESATIVADO');
    expect((await listar(sessaoAna)).status).toBe(401);
    const sessoesAbertas = await comoOwner(
      (tx) =>
        tx.sessao.count({ where: { usuarioId: ana.id, revogadaEm: null } }),
      e.escritorioId,
    );
    expect(sessoesAbertas).toBe(0);
    expect((await login(app, ana.email)).status).toBe(401);
    const renova = await request(app.getHttpServer())
      .post('/auth/renovar')
      .set('Origin', ORIGEM_TESTE)
      .set('Cookie', sessaoAna.cookie);
    expect(renova.status).toBe(401);

    const desativaPendente = await alterar(e.admin, pendente.id, {
      ativo: false,
    });
    expect(desativaPendente.status).toBe(200);
    expect(corpoDe(desativaPendente).estado).toBe('DESATIVADO');
    const convitesVigentes = await comoOwner(
      (tx) =>
        tx.conviteUsuario.count({
          where: { usuarioId: pendente.id, revogadoEm: null, usadoEm: null },
        }),
      e.escritorioId,
    );
    expect(convitesVigentes).toBe(0);
    const token = tokenDoEnvio(
      transporte.envios.find((p) => p.para === pendente.email),
    );
    expect((await aceitar(token)).status).toBe(400);
    expect(corpoDe(await aceitar(token)).message).toBe(MENSAGEM_UNICA);
  });

  it('desativar de novo e idempotente: 200 e nenhuma auditoria nova', async () => {
    const e = await novoEscritorio();
    const ana = await criarUsuario(e.escritorioId, {
      nome: 'Ana',
      email: dominio(),
      papel: 'ANALISTA',
    });
    await alterar(e.admin, ana.id, { ativo: false });
    const outra = await alterar(e.admin, ana.id, { ativo: false });
    expect(outra.status).toBe(200);
    const desativacoes = (await trilhaDo(e.escritorioId)).filter(
      (t) => t.acao === 'DESATIVOU_USUARIO',
    );
    expect(desativacoes).toHaveLength(1);
  });

  it('a trilha guarda acoes de usuario e nenhum token ou senha', async () => {
    const e = await novoEscritorio();
    const email = dominio();
    const criado = await criarPendenteViaApi(e.admin, email);
    await alterar(e.admin, criado.id, { papel: 'ADMIN' });
    await alterar(e.admin, criado.id, { ativo: false });
    const trilha = await trilhaDo(e.escritorioId);
    const acoes = trilha.map((t) => t.acao);
    expect(acoes).toEqual(
      expect.arrayContaining([
        'CRIOU',
        'EMITIU_CONVITE',
        'ENVIOU_CONVITE',
        'ALTEROU_PAPEL',
        'DESATIVOU_USUARIO',
      ]),
    );
    const token = tokenDoEnvio(transporte.envios.find((p) => p.para === email));
    expect(JSON.stringify(trilha)).not.toContain(token);
  });

  it('nenhuma mensagem de e-mail fica gravada na fila (envio direto)', async () => {
    const e = await novoEscritorio();
    await criarPendenteViaApi(e.admin, dominio());
    const filas = await comoOwner(
      (tx) =>
        tx.mensagemEmail.count({ where: { escritorioId: e.escritorioId } }),
      e.escritorioId,
    );
    expect(filas).toBe(0);
  });

  it('grants: o app nao altera e-mail nem escritorio do usuario', async () => {
    const e = await novoEscritorio();
    const ana = await criarUsuario(e.escritorioId, {
      nome: 'Ana',
      email: dominio(),
      papel: 'ANALISTA',
    });
    await expect(
      tenant.run(e.escritorioId, (tx) =>
        tx.usuario.update({
          where: { id: ana.id },
          data: { email: dominio() },
        }),
      ),
    ).rejects.toThrow();
    await expect(
      tenant.run(e.escritorioId, (tx) =>
        tx.usuario.update({
          where: { id: ana.id },
          data: { escritorioId: randomUUID() },
        }),
      ),
    ).rejects.toThrow();
  });
});

// Envio mais recente para o e-mail (o token so existe no texto do e-mail).
const ultimoEnvioPara = (email: string) =>
  transporte.envios.filter((e) => e.para === email).at(-1);

async function usuarioDoBanco(escritorioId: string, id: string) {
  return comoOwner(
    (tx) =>
      tx.usuario.findUnique({
        where: { id },
        select: { ativo: true, desativadoEm: true, senhaHash: true },
      }),
    escritorioId,
  );
}

async function desativadoViaApi(
  escritorioId: string,
  sessao: Sessao,
): Promise<{ id: string; email: string }> {
  const usuario = await criarUsuario(escritorioId, {
    nome: 'Desativado',
    email: dominio(),
    papel: 'ANALISTA',
  });
  const res = await alterar(sessao, usuario.id, { ativo: false });
  expect(res.status).toBe(200);
  return { id: usuario.id, email: usuario.email };
}

describe('GET /usuarios/responsaveis (seletor do Calendario do DP)', () => {
  it('ADMIN e ANALISTA: 200 so com ATIVOS do escritorio, por nome, corpo {id, nome}, no-store', async () => {
    const a = await novoEscritorio();
    const outro = await novoEscritorio();
    const zeca = await criarUsuario(a.escritorioId, {
      nome: 'Zeca',
      email: dominio(),
      papel: 'ANALISTA',
    });
    await criarPendenteViaApi(a.admin, dominio());
    await desativadoViaApi(a.escritorioId, a.admin);
    await criarUsuario(outro.escritorioId, {
      nome: 'Intruso',
      email: dominio(),
      papel: 'ADMIN',
    });
    const anaSessao = await sessaoDe(zeca.email);
    for (const sessao of [a.admin, anaSessao]) {
      const res = await comSessao(
        request(app.getHttpServer()).get('/usuarios/responsaveis'),
        sessao,
      );
      expect(res.status).toBe(200);
      expect(res.headers['cache-control']).toBe('no-store');
      expect(res.body).toEqual([
        { id: a.adminId, nome: 'Admin' },
        { id: zeca.id, nome: 'Zeca' },
      ]);
      expect(Object.keys(listaDe(res)[0]).sort()).toEqual(['id', 'nome']);
      expect(JSON.stringify(res.body)).not.toMatch(/@|senhaHash|papel/);
    }
  });

  it('sem sessao: 401', async () => {
    await request(app.getHttpServer())
      .get('/usuarios/responsaveis')
      .expect(401);
  });
});

describe('POST /usuarios/:id/reativar', () => {
  it('ADMIN: 202 {estado: PENDENTE}, sem token; volta a PENDENTE com senha nova e convite novo enviado', async () => {
    const a = await novoEscritorio();
    const alvo = await desativadoViaApi(a.escritorioId, a.admin);
    const antes = await usuarioDoBanco(a.escritorioId, alvo.id);
    const res = await comSessao(
      request(app.getHttpServer()).post(`/usuarios/${alvo.id}/reativar`),
      a.admin,
    );
    expect(res.status).toBe(202);
    expect(res.body).toEqual({ estado: 'PENDENTE' });
    const token = tokenDoEnvio(ultimoEnvioPara(alvo.email));
    expect(token.length).toBeGreaterThan(20);
    expect(JSON.stringify(res.body)).not.toContain(token);
    const depois = await usuarioDoBanco(a.escritorioId, alvo.id);
    expect(depois).toMatchObject({ ativo: false, desativadoEm: null });
    expect(depois?.senhaHash).not.toBe(antes?.senhaHash);
    const trilha = (await trilhaDo(a.escritorioId)).map((t) => t.acao);
    expect(trilha).toEqual(
      expect.arrayContaining([
        'REATIVOU_USUARIO',
        'EMITIU_CONVITE',
        'ENVIOU_CONVITE',
      ]),
    );
    expect(JSON.stringify(await trilhaDo(a.escritorioId))).not.toContain(token);
  });

  it('a senha antiga nao loga; aceitar o convite novo funciona de ponta a ponta', async () => {
    const a = await novoEscritorio();
    const usuario = await criarUsuario(a.escritorioId, {
      nome: 'Ciclo Completo',
      email: dominio(),
      papel: 'ANALISTA',
    });
    expect((await alterar(a.admin, usuario.id, { ativo: false })).status).toBe(
      200,
    );
    expect(
      (
        await comSessao(
          request(app.getHttpServer()).post(`/usuarios/${usuario.id}/reativar`),
          a.admin,
        )
      ).status,
    ).toBe(202);
    expect((await login(app, usuario.email, SENHA_TESTE)).status).toBe(401);
    const token = tokenDoEnvio(ultimoEnvioPara(usuario.email));
    expect((await aceitar(token)).status).toBe(204);
    expect((await login(app, usuario.email, SENHA_NOVA)).status).toBe(200);
    expect((await login(app, usuario.email, SENHA_TESTE)).status).toBe(401);
  });

  it('ATIVO e PENDENTE: 409 com "usuario nao esta desativado"', async () => {
    const a = await novoEscritorio();
    const ativo = await criarUsuario(a.escritorioId, {
      nome: 'Ativo',
      email: dominio(),
    });
    const pendente = await criarPendenteViaApi(a.admin, dominio());
    for (const id of [ativo.id, pendente.id]) {
      const res = await comSessao(
        request(app.getHttpServer()).post(`/usuarios/${id}/reativar`),
        a.admin,
      );
      expect(res.status).toBe(409);
      expect(corpoDe(res).message).toBe('usuario nao esta desativado');
    }
  });

  it('inexistente ou de outro escritorio: 404', async () => {
    const a = await novoEscritorio();
    const outro = await novoEscritorio();
    const doOutro = await desativadoViaApi(outro.escritorioId, outro.admin);
    for (const id of [randomUUID(), doOutro.id]) {
      const res = await comSessao(
        request(app.getHttpServer()).post(`/usuarios/${id}/reativar`),
        a.admin,
      );
      expect(res.status).toBe(404);
    }
  });

  it('ANALISTA: 403', async () => {
    const a = await novoEscritorio();
    const alvo = await desativadoViaApi(a.escritorioId, a.admin);
    const ana = await criarUsuario(a.escritorioId, {
      nome: 'Analista',
      email: dominio(),
      papel: 'ANALISTA',
    });
    const res = await comSessao(
      request(app.getHttpServer()).post(`/usuarios/${alvo.id}/reativar`),
      await sessaoDe(ana.email),
    );
    expect(res.status).toBe(403);
  });

  it('limite de convites por hora vale: a 4a reativacao na hora da 429 e nada muda no usuario', async () => {
    const a = await novoEscritorio();
    const alvo = await desativadoViaApi(a.escritorioId, a.admin);
    for (let i = 0; i < 3; i++) {
      const ok = await comSessao(
        request(app.getHttpServer()).post(`/usuarios/${alvo.id}/reativar`),
        a.admin,
      );
      expect(ok.status).toBe(202);
      expect((await alterar(a.admin, alvo.id, { ativo: false })).status).toBe(
        200,
      );
    }
    const antes = await usuarioDoBanco(a.escritorioId, alvo.id);
    const res = await comSessao(
      request(app.getHttpServer()).post(`/usuarios/${alvo.id}/reativar`),
      a.admin,
    );
    expect(res.status).toBe(429);
    expect(await usuarioDoBanco(a.escritorioId, alvo.id)).toEqual(antes);
  });

  it('sessao antiga do alvo (mesmo que sobrevivente) fica revogada apos reativar', async () => {
    const a = await novoEscritorio();
    const alvo = await desativadoViaApi(a.escritorioId, a.admin);
    const sessaoId = randomUUID();
    await comoOwner(
      (tx) =>
        tx.sessao.create({
          data: {
            id: sessaoId,
            escritorioId: a.escritorioId,
            usuarioId: alvo.id,
            familia: randomUUID(),
            hashRefresh: randomUUID().replace(/-/g, '').repeat(2),
            expiraEm: new Date(Date.now() + 3_600_000),
          },
        }),
      a.escritorioId,
    );
    expect(
      (
        await comSessao(
          request(app.getHttpServer()).post(`/usuarios/${alvo.id}/reativar`),
          a.admin,
        )
      ).status,
    ).toBe(202);
    const sessao = await comoOwner(
      (tx) => tx.sessao.findUnique({ where: { id: sessaoId } }),
      a.escritorioId,
    );
    expect(sessao?.revogadaEm).not.toBeNull();
  });

  it('duas reativacoes simultaneas: uma 202, outra 409; um unico convite vigente e um unico e-mail', async () => {
    const a = await novoEscritorio();
    const alvo = await desativadoViaApi(a.escritorioId, a.admin);
    const enviosAntes = transporte.envios.filter((e) => e.para === alvo.email);
    const [r1, r2] = await Promise.all(
      [1, 2].map(() =>
        comSessao(
          request(app.getHttpServer()).post(`/usuarios/${alvo.id}/reativar`),
          a.admin,
        ),
      ),
    );
    expect([r1.status, r2.status].sort()).toEqual([202, 409]);
    const vigentes = await comoOwner(
      (tx) =>
        tx.conviteUsuario.count({
          where: { usuarioId: alvo.id, usadoEm: null, revogadoEm: null },
        }),
      a.escritorioId,
    );
    expect(vigentes).toBe(1);
    expect(
      transporte.envios.filter((e) => e.para === alvo.email).length -
        enviosAntes.length,
    ).toBe(1);
  });

  it('convite vigente esquecido de um DESATIVADO e revogado na reativacao', async () => {
    const a = await novoEscritorio();
    const alvo = await desativadoViaApi(a.escritorioId, a.admin);
    const conviteId = randomUUID();
    await comoOwner(
      (tx) =>
        tx.conviteUsuario.create({
          data: {
            id: conviteId,
            escritorioId: a.escritorioId,
            usuarioId: alvo.id,
            hashToken: randomUUID().replace(/-/g, '').repeat(2),
            expiraEm: new Date(Date.now() + 3_600_000),
            criadoEm: new Date(Date.now() - 2 * 3_600_000),
          },
        }),
      a.escritorioId,
    );
    await comSessao(
      request(app.getHttpServer()).post(`/usuarios/${alvo.id}/reativar`),
      a.admin,
    );
    const velho = await comoOwner(
      (tx) => tx.conviteUsuario.findUnique({ where: { id: conviteId } }),
      a.escritorioId,
    );
    expect(velho?.revogadoEm).not.toBeNull();
  });

  it('espera a trava de usuarios e decide depois: ator rebaixado durante a espera leva 403 e nada muda', async () => {
    const a = await novoEscritorio();
    const alvo = await desativadoViaApi(a.escritorioId, a.admin);
    const outroAdmin = await criarUsuario(a.escritorioId, {
      nome: 'Admin 2',
      email: dominio(),
      papel: 'ADMIN',
    });
    const sessaoB = await sessaoDe(outroAdmin.email);
    const { resposta, terminouAntes } = await pedidoEsperandoATrava(
      a.escritorioId,
      () =>
        comSessao(
          request(app.getHttpServer()).post(`/usuarios/${alvo.id}/reativar`),
          sessaoB,
        ),
      async (tx) => {
        await tx.usuario.update({
          where: { id: outroAdmin.id },
          data: { papel: 'ANALISTA' },
        });
      },
    );
    expect(terminouAntes).toBe(false);
    expect(resposta.status).toBe(403);
    expect(await usuarioDoBanco(a.escritorioId, alvo.id)).toMatchObject({
      ativo: false,
      desativadoEm: expect.any(Date) as Date,
    });
  });

  it('429 nao envia e-mail', async () => {
    const a = await novoEscritorio();
    const alvo = await desativadoViaApi(a.escritorioId, a.admin);
    for (let i = 0; i < 3; i++) {
      await comSessao(
        request(app.getHttpServer()).post(`/usuarios/${alvo.id}/reativar`),
        a.admin,
      );
      await alterar(a.admin, alvo.id, { ativo: false });
    }
    const antes = transporte.envios.length;
    const res = await comSessao(
      request(app.getHttpServer()).post(`/usuarios/${alvo.id}/reativar`),
      a.admin,
    );
    expect(res.status).toBe(429);
    expect(transporte.envios.length).toBe(antes);
  });

  it('convite antigo (da reativacao anterior) morre quando ha nova reativacao', async () => {
    const a = await novoEscritorio();
    const alvo = await desativadoViaApi(a.escritorioId, a.admin);
    const reativar = () =>
      comSessao(
        request(app.getHttpServer()).post(`/usuarios/${alvo.id}/reativar`),
        a.admin,
      );
    await reativar();
    const velho = tokenDoEnvio(ultimoEnvioPara(alvo.email));
    await alterar(a.admin, alvo.id, { ativo: false });
    await reativar();
    const novo = tokenDoEnvio(ultimoEnvioPara(alvo.email));
    expect(novo).not.toBe(velho);
    expect((await aceitar(velho)).status).not.toBe(204);
    expect((await aceitar(novo)).status).toBe(204);
  });

  it('reenvio de convite: 404 para DESATIVADO; 202 depois de reativar', async () => {
    const a = await novoEscritorio();
    const alvo = await desativadoViaApi(a.escritorioId, a.admin);
    const reenvio = () =>
      comSessao(
        request(app.getHttpServer()).post(`/convites/${alvo.id}/reenviar`),
        a.admin,
      );
    expect((await reenvio()).status).toBe(404);
    expect(
      (
        await comSessao(
          request(app.getHttpServer()).post(`/usuarios/${alvo.id}/reativar`),
          a.admin,
        )
      ).status,
    ).toBe(202);
    expect((await reenvio()).status).toBe(202);
  });
});
