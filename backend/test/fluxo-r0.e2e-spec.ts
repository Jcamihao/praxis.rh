import { randomUUID } from 'node:crypto';
import { NestExpressApplication } from '@nestjs/platform-express';
import { PrismaClient } from '@prisma/client';
import request from 'supertest';
import { ArmazenamentoPostgres } from '../src/armazenamento/armazenamento-postgres';
import { CriptografiaService } from '../src/criptografia/criptografia.service';
import {
  criarEscritorio,
  descreverErro,
  executar,
} from '../src/ferramentas/criar-escritorio';
import { apagarEscritorios, comoOwner } from './acesso-owner';
import {
  criarApp,
  cookieDe,
  cookiesSessao,
  csrfDe,
  login,
  ORIGEM_TESTE,
  prisma,
  tenant,
} from './auth-fixtures';

// Chave de teste (nao e segredo): o .env local nao traz PRAXIS_RH_MASTER_KEY.
const CHAVE =
  '9a3f51c07e2b48d6a1f0e93c5b7d2a846c1e0f9d3b5a7c28e4f16d0b9a3c5e72';

// Fluxo do R0 de ponta a ponta: escritorios criados pela ferramenta, login, isolamento, trilha,
// sessao e saida. Postgres real, papel praxis_rh_app para o app.
const sufixo = randomUUID().slice(0, 8);
const SENHA_ADMIN = `cavalo-azul-${sufixo}-mesa`;
const EMAIL_A = `admin-a-${sufixo}@escritorio.com`;
const EMAIL_B = `admin-b-${sufixo}@escritorio.com`;
const ESC_A = randomUUID();
const ESC_B = randomUUID();
const DADOS = Buffer.from('ficha do candidato: José da Conceição');

let app: NestExpressApplication;
let owner: PrismaClient;
let originalChave: string | undefined;

beforeAll(async () => {
  originalChave = process.env.PRAXIS_RH_MASTER_KEY;
  process.env.PRAXIS_RH_MASTER_KEY = CHAVE;
  owner = new PrismaClient({
    datasources: { db: { url: process.env.DATABASE_URL_OWNER! } },
  });
  await criarEscritorio(
    {
      nome: `Fluxo A ${sufixo}`,
      nomeAdmin: 'Admin A',
      email: EMAIL_A,
      senha: SENHA_ADMIN,
      escritorioId: ESC_A,
    },
    owner,
  );
  await criarEscritorio(
    {
      nome: `Fluxo B ${sufixo}`,
      nomeAdmin: 'Admin B',
      email: EMAIL_B,
      senha: SENHA_ADMIN,
      escritorioId: ESC_B,
    },
    owner,
  );
  app = await criarApp();
});

afterAll(async () => {
  await app?.close();
  await apagarEscritorios([ESC_A, ESC_B]);
  await owner.$disconnect();
  await prisma.$disconnect();
  if (originalChave === undefined) delete process.env.PRAXIS_RH_MASTER_KEY;
  else process.env.PRAXIS_RH_MASTER_KEY = originalChave;
});

describe('criar escritorio pela ferramenta', () => {
  it('cria o admin ADMIN e liga PESSOAS e ADMISSAO', async () => {
    const admin = await tenant.run(ESC_A, (tx) =>
      tx.usuario.findUnique({
        where: { email: EMAIL_A },
        select: { papel: true, escritorioId: true },
      }),
    );
    expect(admin).toEqual({ papel: 'ADMIN', escritorioId: ESC_A });
    const modulos = await tenant.run(ESC_A, (tx) =>
      tx.moduloEscritorio.findMany({
        where: { escritorioId: ESC_A, ativo: true },
        select: { modulo: true },
      }),
    );
    expect(modulos.map((m) => m.modulo).sort()).toEqual([
      'ADMISSAO',
      'FERIAS',
      'PESSOAS',
      'PONTO',
    ]);
  });

  it('executar usa o papel dono (nao o do app) e devolve o convite que ativa o admin', async () => {
    const email = `admin-c-${sufixo}@escritorio.com`;
    const criado = await executar(
      [
        '--nome',
        `Fluxo C ${sufixo}`,
        '--email',
        email,
        '--nome-admin',
        'Admin C',
      ],
      {
        DATABASE_URL: 'postgresql://x:y@127.0.0.1:1/z',
        DATABASE_URL_OWNER: process.env.DATABASE_URL_OWNER,
      },
    );
    try {
      await login(app, email, SENHA_ADMIN).expect(401);
      await request(app.getHttpServer())
        .post('/publico/convite/aceitar')
        .set('Origin', ORIGEM_TESTE)
        .send({ token: criado.token, senha: SENHA_ADMIN })
        .expect(204);
      await login(app, email, SENHA_ADMIN).expect(200);
    } finally {
      await apagarEscritorios([criado.escritorioId]);
    }
  });

  it('e-mail repetido desfaz tudo: nenhum escritorio nem usuario orfao', async () => {
    const orfao = randomUUID();
    const erro = await criarEscritorio(
      {
        nome: 'Orfao',
        nomeAdmin: 'Admin Orfao',
        email: EMAIL_A,
        senha: SENHA_ADMIN,
        escritorioId: orfao,
      },
      owner,
    ).catch((e: unknown) => e);
    expect(descreverErro(erro)).toBe('e-mail ja cadastrado: nada foi criado');
    const achados = await comoOwner(
      async (tx) => ({
        escritorios: await tx.escritorio.count({ where: { id: orfao } }),
        usuarios: await tx.usuario.count({ where: { escritorioId: orfao } }),
        modulos: await tx.moduloEscritorio.count({
          where: { escritorioId: orfao },
        }),
      }),
      orfao,
    );
    expect(achados).toEqual({ escritorios: 0, usuarios: 0, modulos: 0 });
  });
});

describe('fluxo do admin', () => {
  it('loga e ve so o escritorio A e os quatro modulos do Starter Pack', async () => {
    const res = await login(app, EMAIL_A, SENHA_ADMIN).expect(200);
    const eu = await request(app.getHttpServer())
      .get('/auth/eu')
      .set('Cookie', cookieDe(res))
      .expect(200);
    expect(eu.body).toMatchObject({
      papel: 'ADMIN',
      escritorio: { id: ESC_A },
      modulos: ['PESSOAS', 'ADMISSAO', 'FERIAS', 'PONTO'],
    });
  });

  it('arquivo gravado pelo A le de volta; o B nao le', async () => {
    const armazenamento = new ArmazenamentoPostgres(new CriptografiaService());
    const id = await tenant.run(ESC_A, (tx) =>
      armazenamento.gravar(tx, ESC_A, DADOS),
    );
    const lido = await tenant.run(ESC_A, (tx) =>
      armazenamento.ler(tx, ESC_A, id),
    );
    expect(lido?.equals(DADOS)).toBe(true);
    const doB = await tenant.run(ESC_B, (tx) =>
      armazenamento.ler(tx, ESC_B, id),
    );
    expect(doB).toBeNull();
  });

  it('a trilha do A tem CRIOU sem usuario e LOGIN do admin', async () => {
    const trilha = await tenant.run(ESC_A, (tx) =>
      tx.auditoria.findMany({
        where: { escritorioId: ESC_A },
        select: { acao: true, usuarioId: true, alvo: true },
      }),
    );
    expect(trilha).toContainEqual({
      acao: 'CRIOU',
      usuarioId: null,
      alvo: `Escritorio:${ESC_A}`,
    });
    expect(trilha.some((t) => t.acao === 'LOGIN' && t.usuarioId !== null)).toBe(
      true,
    );
  });

  it('renova a sessao, sai, e o acesso antigo devolve 401', async () => {
    const entrou = await login(app, EMAIL_A, SENHA_ADMIN).expect(200);
    const acessoAntigo = cookieDe(entrou);
    const renovou = await request(app.getHttpServer())
      .post('/auth/renovar')
      .set('Origin', ORIGEM_TESTE)
      .set('Cookie', cookiesSessao(entrou))
      .expect(204);
    await request(app.getHttpServer())
      .post('/auth/sair')
      .set('Origin', ORIGEM_TESTE)
      .set('Cookie', cookiesSessao(renovou))
      .set('x-csrf-token', csrfDe(renovou))
      .expect(204);
    await request(app.getHttpServer())
      .get('/auth/eu')
      .set('Cookie', acessoAntigo)
      .expect(401);
  });
});
