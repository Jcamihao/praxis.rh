import { createHash, randomUUID } from 'node:crypto';
import { NestExpressApplication } from '@nestjs/platform-express';
import { PrismaClient } from '@prisma/client';
import request from 'supertest';
import { gravarConvite } from '../src/convite/grava-convite';
import { hashDoToken } from '../src/links/link-candidato.service';
import { criarEscritorioComConvite } from '../src/ferramentas/criar-escritorio';
import { apagarEscritorios, comoOwner } from './acesso-owner';
import {
  criarApp,
  criarEscritorio,
  criarUsuario,
  login,
  ORIGEM_TESTE,
  prisma,
  tenant,
} from './auth-fixtures';

const HORA_MS = 60 * 60 * 1000;
const SENHA_NOVA = 'girassol-verde-42-janela';
const MENSAGEM_UNICA = 'convite invalido ou expirado';

const ownerPrisma = new PrismaClient({
  datasources: { db: { url: process.env.DATABASE_URL_OWNER! } },
});

// Relogio do teste: null = relogio real; uma data = o instante da regra (validade de 72 h).
let agora: Date | null = null;
const relogio = () => agora ?? new Date();

const mensagemDe = (res: { body: unknown }) =>
  (res.body as { message?: unknown }).message;

const escritoriosCriados: string[] = [];

async function novoConvite() {
  const email = `ana-${randomUUID().slice(0, 8)}@convite.test`;
  const criado = await criarEscritorioComConvite(
    { nome: 'Escritorio Convite', email, nomeAdmin: 'Ana Convite' },
    ownerPrisma,
  );
  escritoriosCriados.push(criado.escritorioId);
  return { ...criado, email };
}

const aceitar = (app: NestExpressApplication, token: string, senha: string) =>
  request(app.getHttpServer())
    .post('/publico/convite/aceitar')
    .set('Origin', ORIGEM_TESTE)
    .send({ token, senha });

const sha256 = (valor: string) =>
  createHash('sha256').update(valor).digest('hex');

describe('convite de usuario: aceite, validade e isolamento', () => {
  let app: NestExpressApplication;

  beforeAll(async () => {
    app = await criarApp(relogio);
  });

  afterAll(async () => {
    await app.close();
    await apagarEscritorios(escritoriosCriados);
    await ownerPrisma.$disconnect();
    await prisma.$disconnect();
  });

  afterEach(() => {
    agora = null;
  });

  it('conta pendente nao entra; aceitar devolve 204 sem corpo e o login passa a valer', async () => {
    const convite = await novoConvite();
    const antes = await login(app, convite.email, SENHA_NOVA);
    expect(antes.status).toBe(401);

    const res = await aceitar(app, convite.token, SENHA_NOVA);
    expect(res.status).toBe(204);
    expect(res.headers['cache-control']).toBe('no-store');

    const depois = await login(app, convite.email, SENHA_NOVA);
    expect(depois.status).toBe(200);
  });

  it('senha fraca: 422 e o convite continua valido', async () => {
    const convite = await novoConvite();
    const fraca = await aceitar(app, convite.token, '1234');
    expect(fraca.status).toBe(422);
    const ok = await aceitar(app, convite.token, SENHA_NOVA);
    expect(ok.status).toBe(204);
  });

  it('uso unico: o segundo aceite recebe a mesma mensagem de convite invalido', async () => {
    const convite = await novoConvite();
    expect((await aceitar(app, convite.token, SENHA_NOVA)).status).toBe(204);
    const segundo = await aceitar(app, convite.token, SENHA_NOVA);
    expect(segundo.status).toBe(400);
    expect(mensagemDe(segundo)).toBe(MENSAGEM_UNICA);
  });

  it('validade de 72 h: 71h59 aceita; 72h01 recusa', async () => {
    const dentro = await novoConvite();
    agora = new Date(Date.now() + 72 * HORA_MS - 60 * 1000);
    expect((await aceitar(app, dentro.token, SENHA_NOVA)).status).toBe(204);

    const fora = await novoConvite();
    agora = new Date(Date.now() + 72 * HORA_MS + 60 * 1000);
    const expirado = await aceitar(app, fora.token, SENHA_NOVA);
    expect(expirado.status).toBe(400);
    expect(mensagemDe(expirado)).toBe(MENSAGEM_UNICA);
  });

  it('reemitir invalida o convite anterior', async () => {
    const primeiro = await novoConvite();
    const segundo = await comoOwner(
      (tx) =>
        gravarConvite(
          tx,
          {
            escritorioId: primeiro.escritorioId,
            usuarioId: primeiro.usuarioId,
          },
          new Date(),
        ),
      primeiro.escritorioId,
    );
    expect((await aceitar(app, primeiro.token, SENHA_NOVA)).status).toBe(400);
    expect((await aceitar(app, segundo.token, SENHA_NOVA)).status).toBe(204);
  });

  it('aceitar derruba as sessoes antigas do usuario', async () => {
    const convite = await novoConvite();
    await comoOwner(
      (tx) =>
        tx.sessao.create({
          data: {
            escritorioId: convite.escritorioId,
            usuarioId: convite.usuarioId,
            familia: randomUUID(),
            hashRefresh: sha256(randomUUID()),
            expiraEm: new Date(Date.now() + 24 * HORA_MS),
          },
        }),
      convite.escritorioId,
    );
    expect((await aceitar(app, convite.token, SENHA_NOVA)).status).toBe(204);
    const sessoes = await comoOwner(
      (tx) => tx.sessao.findMany({ where: { usuarioId: convite.usuarioId } }),
      convite.escritorioId,
    );
    expect(sessoes.length).toBeGreaterThan(0);
    expect(sessoes.every((s) => s.revogadaEm !== null)).toBe(true);
  });

  it('o banco e a trilha guardam so o hash, nunca o token nem a senha', async () => {
    const convite = await novoConvite();
    expect((await aceitar(app, convite.token, SENHA_NOVA)).status).toBe(204);
    const { linhas, trilha } = await comoOwner(
      async (tx) => ({
        linhas: await tx.conviteUsuario.findMany({
          where: { escritorioId: convite.escritorioId },
        }),
        trilha: await tx.auditoria.findMany({
          where: { escritorioId: convite.escritorioId },
        }),
      }),
      convite.escritorioId,
    );
    const texto = JSON.stringify({ linhas, trilha });
    expect(texto).not.toContain(convite.token);
    expect(texto).not.toContain(SENHA_NOVA);
    expect(linhas[0].hashToken).toBe(hashDoToken(convite.token));
    const acoes = trilha.map((t) => t.acao);
    expect(acoes).toEqual(
      expect.arrayContaining(['EMITIU_CONVITE', 'ACEITOU_CONVITE']),
    );
  });

  it('RLS: sem contexto nao le convite; outro escritorio nao le; o hash do convite le a linha', async () => {
    const convite = await novoConvite();
    const outro = await criarEscritorio(`Outro ${randomUUID().slice(0, 6)}`);
    escritoriosCriados.push(outro);

    const semContexto = await prisma.$transaction(
      (tx) =>
        tx.$queryRaw<
          { n: number }[]
        >`SELECT count(*)::int AS n FROM "ConviteUsuario"`,
    );
    expect(semContexto[0].n).toBe(0);

    const doOutro = await tenant.run(outro, (tx) =>
      tx.conviteUsuario.count({
        where: { escritorioId: convite.escritorioId },
      }),
    );
    expect(doOutro).toBe(0);

    const hash = hashDoToken(convite.token);
    const achado = await tenant.runConvite(hash, (tx) =>
      tx.conviteUsuario.findFirst({ where: { hashToken: hash } }),
    );
    expect(achado).not.toBeNull();
    const naoAchado = await tenant.runConvite(sha256('outro'), (tx) =>
      tx.conviteUsuario.findFirst({ where: { hashToken: sha256('outro') } }),
    );
    expect(naoAchado).toBeNull();
  });

  it('duas aceitacoes simultaneas: uma 204, a outra 400 e uma so auditoria ACEITOU_CONVITE', async () => {
    const convite = await novoConvite();
    const [a, b] = await Promise.all([
      aceitar(app, convite.token, SENHA_NOVA),
      aceitar(app, convite.token, SENHA_NOVA),
    ]);
    expect([a.status, b.status].sort()).toEqual([204, 400]);
    const aceites = await comoOwner(
      (tx) =>
        tx.auditoria.count({
          where: {
            escritorioId: convite.escritorioId,
            acao: 'ACEITOU_CONVITE',
            alvo: `Usuario:${convite.usuarioId}`,
          },
        }),
      convite.escritorioId,
    );
    expect(aceites).toBe(1);
  });

  it('aceite marca usadoEm no banco; reativar o usuario nao reabre o convite', async () => {
    const convite = await novoConvite();
    expect((await aceitar(app, convite.token, SENHA_NOVA)).status).toBe(204);
    const [linha] = await comoOwner(
      (tx) =>
        tx.$queryRaw<{ usadoEm: Date | null }[]>`
          SELECT "usadoEm" FROM "ConviteUsuario" WHERE "usuarioId" = ${convite.usuarioId}`,
      convite.escritorioId,
    );
    expect(linha.usadoEm).not.toBeNull();
    await comoOwner(
      (tx) =>
        tx.usuario.update({
          where: { id: convite.usuarioId },
          data: { ativo: false },
        }),
      convite.escritorioId,
    );
    const reuso = await aceitar(app, convite.token, SENHA_NOVA);
    expect(reuso.status).toBe(400);
    expect(mensagemDe(reuso)).toBe(MENSAGEM_UNICA);
  });

  it('duas emissoes em paralelo para o mesmo usuario deixam um unico convite pendente', async () => {
    const convite = await novoConvite();
    const emitir = () =>
      comoOwner(
        (tx) =>
          gravarConvite(
            tx,
            {
              escritorioId: convite.escritorioId,
              usuarioId: convite.usuarioId,
            },
            new Date(),
          ),
        convite.escritorioId,
      );
    await Promise.all([emitir(), emitir(), emitir()]);
    const pendentes = await comoOwner(
      (tx) =>
        tx.conviteUsuario.count({
          where: {
            usuarioId: convite.usuarioId,
            usadoEm: null,
            revogadoEm: null,
          },
        }),
      convite.escritorioId,
    );
    expect(pendentes).toBe(1);
  });

  it('usuario ja ativo nao aceita convite', async () => {
    const escritorioId = await criarEscritorio(
      `Ativo ${randomUUID().slice(0, 6)}`,
    );
    escritoriosCriados.push(escritorioId);
    const ativo = await criarUsuario(escritorioId, {
      nome: 'Bia Ativa',
      email: `bia-${randomUUID().slice(0, 8)}@convite.test`,
    });
    const token = `token-de-teste-${randomUUID()}`;
    await comoOwner(
      (tx) =>
        tx.conviteUsuario.create({
          data: {
            escritorioId,
            usuarioId: ativo.id,
            hashToken: hashDoToken(token),
            expiraEm: new Date(Date.now() + 24 * HORA_MS),
          },
        }),
      escritorioId,
    );
    const res = await aceitar(app, token, SENHA_NOVA);
    expect(res.status).toBe(400);
    expect(mensagemDe(res)).toBe(MENSAGEM_UNICA);
  });
});

describe('convite de usuario: limite de falhas por IP', () => {
  it('depois de 20 falhas de token o IP recebe 429 com Retry-After', async () => {
    const app = await criarApp(relogio);
    try {
      const statuses: number[] = [];
      for (let i = 0; i < 21; i++) {
        const res = await aceitar(app, 'curto', SENHA_NOVA);
        statuses.push(res.status);
        if (i === 20) expect(res.headers['retry-after']).toBeDefined();
      }
      expect(statuses.slice(0, 20).every((s) => s === 400)).toBe(true);
      expect(statuses[20]).toBe(429);
    } finally {
      await app.close();
    }
  });

  it('21 tokens bem formados mas inexistentes: o 21o recebe 429', async () => {
    const app = await criarApp(relogio);
    try {
      const statuses: number[] = [];
      for (let i = 0; i < 21; i++) {
        const res = await aceitar(
          app,
          `token-inexistente-${randomUUID()}`,
          SENHA_NOVA,
        );
        statuses.push(res.status);
      }
      expect(statuses.slice(0, 20).every((s) => s === 400)).toBe(true);
      expect(statuses[20]).toBe(429);
    } finally {
      await app.close();
    }
  });
});
