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
} from './auth-fixtures';

// Teste de 14 dias na API real (Postgres, papel praxis_rh_app). Conta vencida: 402 em tudo que e autenticado.
const DIA_MS = 24 * 60 * 60 * 1000;
const sufixo = randomUUID().slice(0, 8);
const escritorios: string[] = [];
let app: NestExpressApplication;
let sessaoAntiga: Sessao;

type Sessao = { cookie: string; csrf: string };

const ENCERRADO = {
  statusCode: 402,
  message: 'teste encerrado',
  codigo: 'TESTE_ENCERRADO',
};

async function definirTeste(escritorioId: string, testeAte: Date | null) {
  await comoOwner(
    (tx) =>
      tx.escritorio.update({ where: { id: escritorioId }, data: { testeAte } }),
    escritorioId,
  );
}

async function entrar(
  email: string,
): Promise<{ status: number; sessao: Sessao }> {
  const res = await login(app, email);
  const sessao =
    res.status === 200
      ? { cookie: cookiesSessao(res), csrf: csrfDe(res) }
      : { cookie: '', csrf: '' };
  return { status: res.status, sessao };
}

const autenticado = (
  sessao: Sessao,
  metodo: 'get' | 'post',
  caminho: string,
) => {
  const req = request(app.getHttpServer())
    [metodo](caminho)
    .set('Origin', ORIGEM_TESTE)
    .set('Cookie', sessao.cookie);
  return metodo === 'post' ? req.set('x-csrf-token', sessao.csrf) : req;
};

const renovar = (sessao: Sessao) =>
  request(app.getHttpServer())
    .post('/auth/renovar')
    .set('Origin', ORIGEM_TESTE)
    .set('Cookie', sessao.cookie);

describe('teste de 14 dias: conta encerrada (fatia 5)', () => {
  let vencido: string;
  let noPrazo: string;
  let semTeste: string;
  let admVencido: string;
  let admNoPrazo: string;
  let admSemTeste: string;
  const senha = 'senha-de-teste-e2e-1';

  beforeAll(async () => {
    app = await criarApp();
    vencido = await criarEscritorio(`teste-venc-${sufixo}`);
    noPrazo = await criarEscritorio(`teste-prazo-${sufixo}`);
    semTeste = await criarEscritorio(`teste-nulo-${sufixo}`);
    escritorios.push(vencido, noPrazo, semTeste);
    admVencido = (
      await criarUsuario(vencido, {
        nome: 'Adm V',
        email: `adm-v-${sufixo}@teste.test`,
        papel: 'ADMIN',
      })
    ).email;
    admNoPrazo = (
      await criarUsuario(noPrazo, {
        nome: 'Adm P',
        email: `adm-p-${sufixo}@teste.test`,
        papel: 'ADMIN',
      })
    ).email;
    admSemTeste = (
      await criarUsuario(semTeste, {
        nome: 'Adm N',
        email: `adm-n-${sufixo}@teste.test`,
        papel: 'ADMIN',
      })
    ).email;
    await definirTeste(noPrazo, new Date(Date.now() + 5 * DIA_MS));
  });

  afterAll(async () => {
    await apagarEscritorios(escritorios);
    await app?.close();
  });

  it('antes de vencer, a sessao da conta funciona', async () => {
    const r = await entrar(admVencido);
    expect(r.status).toBe(200);
    await definirTeste(vencido, new Date(Date.now() - DIA_MS));
    sessaoAntiga = r.sessao;
  });

  it('vencido: login com senha correta responde 402 e nao cria sessao', async () => {
    const res = await login(app, admVencido, senha);
    expect(res.status).toBe(402);
    expect(res.body).toMatchObject(ENCERRADO);
    expect(res.headers['set-cookie']).toBeUndefined();
  });

  it('vencido: senha errada continua 401 generico (nao revela o estado)', async () => {
    const res = await login(app, admVencido, 'senha-errada-qualquer-1');
    expect(res.status).toBe(401);
  });

  it('vencido: sessao antiga responde 402 na API autenticada', async () => {
    const antiga = sessaoAntiga;
    const res = await autenticado(antiga, 'get', '/auth/eu');
    expect(res.status).toBe(402);
    expect(res.body).toMatchObject(ENCERRADO);
  });

  it('vencido: renovar com a sessao antiga responde 402', async () => {
    const antiga = sessaoAntiga;
    const res = await renovar(antiga);
    expect(res.status).toBe(402);
    expect(res.body).toMatchObject(ENCERRADO);
  });

  it('vencido: sair tambem responde 402 (logout some no cliente)', async () => {
    const antiga = sessaoAntiga;
    const res = await autenticado(antiga, 'post', '/auth/sair');
    expect(res.status).toBe(402);
  });

  it('no prazo e sem teste (null): login e API funcionam normalmente', async () => {
    const noPrazoLogin = await entrar(admNoPrazo);
    expect(noPrazoLogin.status).toBe(200);
    expect(
      (await autenticado(noPrazoLogin.sessao, 'get', '/auth/eu')).status,
    ).toBe(200);
    const semTesteLogin = await entrar(admSemTeste);
    expect(semTesteLogin.status).toBe(200);
    expect(
      (await autenticado(semTesteLogin.sessao, 'get', '/auth/eu')).status,
    ).toBe(200);
  });

  it('o encerramento de um escritorio nao afeta o outro', async () => {
    const r = await entrar(admSemTeste);
    expect(r.status).toBe(200);
  });

  it('limpar testeAte (conta assinou): a MESMA sessao volta a funcionar', async () => {
    const antiga = sessaoAntiga;
    await definirTeste(vencido, null);
    expect((await autenticado(antiga, 'get', '/auth/eu')).status).toBe(200);
    const renovada = await renovar(antiga);
    expect(renovada.status).toBe(204);
    expect((await entrar(admVencido)).status).toBe(200);
  });
});
