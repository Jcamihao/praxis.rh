import { randomUUID } from 'node:crypto';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { apagarEscritorios } from './acesso-owner';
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

// HTTP real da mensageria com stub do Resend (node:http na porta 0): outbox cifrado, mascara na
// listagem, papeis, isolamento, maquina de estados (429 retrya, sem chave fica FILA) e grants.
const sufixo = randomUUID().slice(0, 8);
const emailAdmA = `adm-n-${sufixo}@escritorio.com`;
const emailAnaA = `ana-n-${sufixo}@escritorio.com`;
const emailAdmB = `adm-nb-${sufixo}@escritorio.com`;

let A: string;
let B: string;
let app: NestExpressApplication;
let appSemChave: NestExpressApplication | undefined;

type Sessao = { cookie: string; csrf: string };
type StubChamada = {
  corpo: Record<string, unknown>;
  autorizacao: string;
  usuarioAgente: string;
};
const recebidas: StubChamada[] = [];
let modoStub: 'ok' | number = 'ok';
let stub: Server | undefined;

// Stub do POST /emails do Resend: valida cabecalos obrigatorios e devolve o modo pedido.
async function subirStub(): Promise<string> {
  stub = createServer((req, res) => {
    let bruto = '';
    req.on('data', (c: Buffer) => (bruto += c.toString()));
    req.on('end', () => {
      recebidas.push({
        corpo: bruto ? (JSON.parse(bruto) as Record<string, unknown>) : {},
        autorizacao: String(req.headers.authorization ?? ''),
        usuarioAgente: String(req.headers['user-agent'] ?? ''),
      });
      const json =
        modoStub === 'ok'
          ? { statusCode: 200, corpo: { id: `stub-${recebidas.length}` } }
          : {
              statusCode: modoStub,
              corpo: { statusCode: String(modoStub), message: 'stub' },
            };
      res.writeHead(json.statusCode, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(json.corpo));
    });
  });
  await new Promise<void>((resolve) => stub!.listen(0, '127.0.0.1', resolve));
  const porta = (stub.address() as AddressInfo).port;
  return `http://127.0.0.1:${porta}/emails`;
}

const corpoDe = (r: { body: unknown }) => r.body as Record<string, unknown>;
const listaDe = (r: { body: unknown }) => r.body as Record<string, unknown>[];

async function sessaoDe(email: string, alvo = app): Promise<Sessao> {
  const res = await login(alvo, email).expect(200);
  return { cookie: cookiesSessao(res), csrf: csrfDe(res) };
}

const post = (s: Sessao, caminho: string) =>
  request(app.getHttpServer())
    .post(caminho)
    .set('Cookie', s.cookie)
    .set('Origin', ORIGEM_TESTE)
    .set('x-csrf-token', s.csrf);

const postEm = (alvo: NestExpressApplication, s: Sessao, caminho: string) =>
  request(alvo.getHttpServer())
    .post(caminho)
    .set('Cookie', s.cookie)
    .set('Origin', ORIGEM_TESTE)
    .set('x-csrf-token', s.csrf);

const ler = (s: Sessao, alvo = app) =>
  request(alvo.getHttpServer())
    .get('/mensagens')
    .set('Cookie', s.cookie)
    .set('Origin', ORIGEM_TESTE);

beforeAll(async () => {
  process.env.PRAXIS_RH_RESEND_API_KEY = 're_stub_teste';
  process.env.PRAXIS_RH_RESEND_URL = await subirStub();
  A = await criarEscritorio(`NM-${sufixo}`);
  B = await criarEscritorio(`NB-${sufixo}`);
  await criarUsuario(A, { nome: 'Ana A', email: emailAnaA });
  await criarUsuario(A, { nome: 'Adm A', email: emailAdmA, papel: 'ADMIN' });
  await criarUsuario(B, { nome: 'Adm B', email: emailAdmB, papel: 'ADMIN' });
  app = await criarApp();
});

afterAll(async () => {
  await app?.close();
  await appSemChave?.close();
  delete process.env.PRAXIS_RH_RESEND_API_KEY;
  delete process.env.PRAXIS_RH_RESEND_URL;
  stub?.close();
  await apagarEscritorios([A, B]);
  await prisma.$disconnect();
});

describe('POST /mensagens/teste com Resend plugado', () => {
  it('manda para o e-mail do proprio ADMIN com os cabecalos que o Resend exige', async () => {
    const s = await sessaoDe(emailAdmA);
    const res = await post(s, '/mensagens/teste').expect(201);
    expect(corpoDe(res)).toMatchObject({ estado: 'ENVIADA' });
    expect(recebidas).toHaveLength(1);
    const chamada = recebidas[0];
    expect(chamada.autorizacao).toBe('Bearer re_stub_teste');
    expect(chamada.usuarioAgente).toContain('praxis-rh');
    expect(chamada.corpo).toMatchObject({
      from: 'no-reply@praxishq.com.br',
      to: [emailAdmA],
      subject: 'Teste de envio: Praxis RH',
    });
    expect(String(chamada.corpo.text)).toContain(
      'envio de e-mails do Praxis RH',
    );
  });

  it('GET /mensagens lista metadados mascarados e nunca conteudo', async () => {
    const s = await sessaoDe(emailAdmA);
    const res = await ler(s).expect(200);
    const linhas = listaDe(res);
    expect(linhas).toHaveLength(1);
    expect(linhas[0]).toMatchObject({
      origem: 'TESTE',
      destinatarioMascara: 'a***@e***.com',
      estado: 'ENVIADA',
      tentativas: 0,
      ultimoErro: null,
    });
    expect(linhas[0].enviadoEm).toEqual(expect.any(String));
    const bruto = JSON.stringify(res.body);
    expect(bruto).not.toContain('Teste Praxis.rh');
    expect(bruto).not.toContain(emailAdmA);
    expect(bruto).not.toContain('v1.');
  });

  it('ANALISTA nao ve nem drena nada (403)', async () => {
    const s = await sessaoDe(emailAnaA);
    await ler(s).expect(403);
    await post(s, '/mensagens/reenviar').expect(403);
    await post(s, '/mensagens/teste').expect(403);
  });

  it('escritorio B nao ve as mensagens de A (RLS)', async () => {
    const s = await sessaoDe(emailAdmB);
    const res = await ler(s).expect(200);
    expect(listaDe(res)).toHaveLength(0);
  });
});

describe('maquina de estados', () => {
  it('429 e transiente: FALHA com tentativas=1 e reenviar recupera', async () => {
    const s = await sessaoDe(emailAdmA);
    modoStub = 429;
    const res = await post(s, '/mensagens/teste').expect(201);
    expect(corpoDe(res)).toMatchObject({ estado: 'FALHA' });
    let linhas = listaDe(await ler(s).expect(200));
    expect(linhas[0]).toMatchObject({
      estado: 'FALHA',
      tentativas: 1,
    });
    expect(String(linhas[0].ultimoErro)).toContain('resend 429');
    modoStub = 'ok';
    const dreno = await post(s, '/mensagens/reenviar').expect(201);
    expect(corpoDe(dreno)).toEqual({ enviadas: 1, falhas: 0, puladas: 0 });
    linhas = listaDe(await ler(s).expect(200));
    expect(linhas[0]).toMatchObject({ estado: 'ENVIADA' });
  });

  it('sem PRAXIS_RH_RESEND_API_KEY: nada quebra, mensagem fica FILA sem chamar o Resend', async () => {
    process.env.PRAXIS_RH_RESEND_API_KEY = '';
    appSemChave = await criarApp();
    const chamadasAntes = recebidas.length;
    const s = await sessaoDe(emailAdmA, appSemChave);
    const res = await postEm(appSemChave, s, '/mensagens/teste').expect(201);
    expect(corpoDe(res)).toMatchObject({ estado: 'FILA' });
    expect(recebidas).toHaveLength(chamadasAntes);
  });
});

describe('grants do papel do app sobre MensagemEmail', () => {
  const privilegioDeTabela = async (privilegio: string) => {
    const [linha] = await prisma.$queryRaw<{ ok: boolean }[]>`
      SELECT has_table_privilege('praxis_rh_app', '"MensagemEmail"', ${privilegio}) AS ok`;
    return linha.ok;
  };
  const privilegioDeColuna = async (coluna: string) => {
    const [linha] = await prisma.$queryRaw<{ ok: boolean }[]>`
      SELECT has_column_privilege('praxis_rh_app', '"MensagemEmail"', ${coluna}, 'UPDATE') AS ok`;
    return linha.ok;
  };

  it('SELECT e INSERT sim; DELETE nao; UPDATE so na maquina de estados', async () => {
    expect(await privilegioDeTabela('SELECT')).toBe(true);
    expect(await privilegioDeTabela('INSERT')).toBe(true);
    expect(await privilegioDeTabela('DELETE')).toBe(false);
    expect(await privilegioDeColuna('estado')).toBe(true);
    expect(await privilegioDeColuna('tentativas')).toBe(true);
    expect(await privilegioDeColuna('ultimoErro')).toBe(true);
    expect(await privilegioDeColuna('enviadoEm')).toBe(true);
    expect(await privilegioDeColuna('destinatarioCifrado')).toBe(false);
    expect(await privilegioDeColuna('assuntoCifrado')).toBe(false);
    expect(await privilegioDeColuna('corpoCifrado')).toBe(false);
    expect(await privilegioDeColuna('destinatarioMascara')).toBe(false);
  });
});
