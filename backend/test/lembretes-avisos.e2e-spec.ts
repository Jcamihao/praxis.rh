import { randomUUID } from 'node:crypto';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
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
} from './auth-fixtures';

// M3: POST /lembretes/avisar-vencidos — um e-mail por usuario agregando os vencidos do dia,
// dedupe no mesmo dia e papel ADMIN. Titulo cifrado nunca aparece na fila em claro.
const sufixo = randomUUID().slice(0, 8);
const emailAdmA = `adm-lv-${sufixo}@escritorio.com`;
const emailAnaA = `ana-lv-${sufixo}@escritorio.com`;
const emailAdmB = `adm-lvb-${sufixo}@escritorio.com`;

let A: string;
let B: string;
let app: NestExpressApplication;
let anaId: string;

let stub: Server | undefined;
type Recebida = { to: unknown; text: unknown; subject: unknown };
const recebidas: Recebida[] = [];

async function subirStub(): Promise<string> {
  stub = createServer((req, res) => {
    let bruto = '';
    req.on('data', (c: Buffer) => (bruto += c.toString()));
    req.on('end', () => {
      const corpo = (
        bruto ? (JSON.parse(bruto) as Record<string, unknown>) : {}
      ) as {
        to?: unknown;
        text?: unknown;
        subject?: unknown;
      };
      recebidas.push({
        to: corpo.to,
        text: corpo.text,
        subject: corpo.subject,
      });
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ id: `stub-${recebidas.length}` }));
    });
  });
  await new Promise<void>((resolve) => stub!.listen(0, '127.0.0.1', resolve));
  return `http://127.0.0.1:${(stub.address() as AddressInfo).port}/emails`;
}

type Sessao = { cookie: string; csrf: string };
type Corpo = Record<string, unknown>;
const corpo = (r: { body: unknown }): Corpo => r.body as Corpo;

async function sessaoDe(email: string): Promise<Sessao> {
  const res = await login(app, email).expect(200);
  return { cookie: cookiesSessao(res), csrf: csrfDe(res) };
}

const escrever = (
  s: Sessao,
  metodo: 'post' | 'put',
  caminho: string,
  corpoEnviado?: unknown,
): request.Test =>
  request(app.getHttpServer())
    [metodo](caminho)
    .set('Cookie', s.cookie)
    .set('Origin', ORIGEM_TESTE)
    .set('x-csrf-token', s.csrf)
    .send(corpoEnviado as object);

async function esperar(cond: () => boolean, ms = 3000): Promise<void> {
  const inicio = Date.now();
  while (!cond() && Date.now() - inicio < ms) {
    await new Promise((r) => setTimeout(r, 25));
  }
  if (!cond()) throw new Error('tempo esgotado esperando o stub');
}

async function criarLembrete(
  s: Sessao,
  titulo: string,
  venceEm: string,
): Promise<string> {
  const res = await escrever(s, 'post', '/lembretes', {
    titulo,
    venceEm,
  }).expect(201);
  return corpo(res).id as string;
}

// Ontem (dia civil de Sao Paulo) para garantir "vencido" sem depender do relogio do CI.
function ontem(): string {
  const d = new Date(
    `${new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' })}T12:00:00Z`,
  );
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

function amanha(): string {
  const d = new Date(
    `${new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' })}T12:00:00Z`,
  );
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

beforeAll(async () => {
  process.env.PRAXIS_RH_RESEND_API_KEY = 're_stub_teste';
  process.env.PRAXIS_RH_RESEND_URL = await subirStub();
  A = await criarEscritorio(`LA-${sufixo}`);
  B = await criarEscritorio(`LB-${sufixo}`);
  await criarUsuario(A, { nome: 'Adm A', email: emailAdmA, papel: 'ADMIN' });
  anaId = (await criarUsuario(A, { nome: 'Ana A', email: emailAnaA })).id;
  await criarUsuario(B, {
    nome: 'Adm B',
    email: emailAdmB,
    papel: 'ADMIN',
  });
  app = await criarApp();
});

afterAll(async () => {
  await app?.close();
  delete process.env.PRAXIS_RH_RESEND_API_KEY;
  delete process.env.PRAXIS_RH_RESEND_URL;
  stub?.close();
  await apagarEscritorios([A, B]);
  await prisma.$disconnect();
});

describe('POST /lembretes/avisar-vencidos', () => {
  it('ANALISTA nao dispara aviso (403)', async () => {
    const ana = await sessaoDe(emailAnaA);
    await escrever(ana, 'post', '/lembretes/avisar-vencidos', {}).expect(403);
  });

  it('nada vencido: zeros e stub quieto', async () => {
    const s = await sessaoDe(emailAdmA);
    await criarLembrete(s, 'entrega do cracha', amanha());
    const res = await escrever(
      s,
      'post',
      '/lembretes/avisar-vencidos',
      {},
    ).expect(200);
    expect(corpo(res)).toEqual({ avisados: 0, jaAvisados: 0, semEmail: 0 });
    await new Promise((r) => setTimeout(r, 150));
    expect(recebidas).toHaveLength(0);
  });

  it('agrega os vencidos do ANALISTA em um e-mail so com os titulos decifrados', async () => {
    const ana = await sessaoDe(emailAnaA);
    const s = await sessaoDe(emailAdmA);
    await criarLembrete(ana, 'cobrar RG do Pedro', ontem());
    await criarLembrete(ana, 'renovar convenio do Dr. Ivo', ontem());
    const antes = recebidas.length;
    const res = await escrever(
      s,
      'post',
      '/lembretes/avisar-vencidos',
      {},
    ).expect(200);
    expect(corpo(res)).toEqual({ avisados: 1, jaAvisados: 0, semEmail: 0 });
    await esperar(() => recebidas.length >= antes + 1);
    const e = recebidas[antes];
    expect(e.to).toEqual([emailAnaA]);
    expect(String(e.subject)).toContain('(2)');
    expect(String(e.text)).toContain('cobrar RG do Pedro');
    expect(String(e.text)).toContain('renovar convenio do Dr. Ivo');
    // o titulo cifrado nao vazou para a fila nem para o historico
    const bruto = JSON.stringify(recebidas);
    expect(bruto).not.toContain('v1.');
    const fila = await comoOwner(
      (tx) => tx.mensagemEmail.findMany({ where: { escritorioId: A } }),
      A,
    );
    expect(fila.every((m) => !m.corpoCifrado.includes('cobrar RG'))).toBe(true);
  });

  it('mesmo dia nao reavisa', async () => {
    const s = await sessaoDe(emailAdmA);
    const antes = recebidas.length;
    const res = await escrever(
      s,
      'post',
      '/lembretes/avisar-vencidos',
      {},
    ).expect(200);
    expect(corpo(res).jaAvisados).toBe(1);
    expect(corpo(res).avisados).toBe(0);
    await new Promise((r) => setTimeout(r, 150));
    expect(recebidas).toHaveLength(antes);
  });

  it('concluido nao entra no e-mail (mesmo vencendo)', async () => {
    const ana = await sessaoDe(emailAnaA);
    const s = await sessaoDe(emailAdmA);
    const id = await criarLembrete(ana, 'devolver furadeira', ontem());
    await escrever(ana, 'post', `/lembretes/${id}/concluir`, {}).expect(200);
    // limpa o dedupe de hoje para a Ana poder receber um novo aviso do ADMIN dela
    await comoOwner(
      (tx) =>
        tx.mensagemEmail.deleteMany({
          where: { escritorioId: A, origem: 'LEMBRETE', referenciaId: anaId },
        }),
      A,
    );
    const antes = recebidas.length;
    const res = await escrever(
      s,
      'post',
      '/lembretes/avisar-vencidos',
      {},
    ).expect(200);
    expect(corpo(res).avisados).toBe(1);
    await esperar(() => recebidas.length >= antes + 1);
    expect(String(recebidas[antes].text)).not.toContain('devolver furadeira');
    expect(String(recebidas[antes].text)).toContain('cobrar RG do Pedro');
  });

  it('escritorio B: sem lembretes proprios, nao ve nada de A', async () => {
    const sB = await sessaoDe(emailAdmB);
    const antes = recebidas.length;
    const res = await escrever(
      sB,
      'post',
      '/lembretes/avisar-vencidos',
      {},
    ).expect(200);
    expect(corpo(res)).toEqual({ avisados: 0, jaAvisados: 0, semEmail: 0 });
    await new Promise((r) => setTimeout(r, 150));
    expect(recebidas).toHaveLength(antes);
  });
});
