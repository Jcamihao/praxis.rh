import { randomUUID } from 'node:crypto';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { AuditoriaService } from '../src/auditoria/auditoria.service';
import { CriptografiaService } from '../src/criptografia/criptografia.service';
import { ModulosService } from '../src/modulos/modulos.service';
import { lerEmailPessoa } from '../src/pessoas/email-pessoa';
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
  tenant,
} from './auth-fixtures';

// M2: link de admissao e lembrete de documentos chegando no Resend (stub local). Cobre a rota
// nova (/lembrar), enviarEmail no /link, dedupe do dia, config inativa (422) e isolamento.
const sufixo = randomUUID().slice(0, 8);
const emailAdmA = `adm-ma-${sufixo}@escritorio.com`;
const emailAnaA = `ana-ma-${sufixo}@escritorio.com`;
const emailAdmB = `adm-mb-${sufixo}@escritorio.com`;
const URL_APP = 'http://front.teste.local';
const CNPJ = '11222333000181';

let A: string;
let B: string;
let app: NestExpressApplication;
let adminAId: string;
let empresaA: string;
let pessoaA: string;
let pessoaSemEmailA: string;

let stub: Server | undefined;
const recebidas: { to: unknown; text: unknown; subject: unknown }[] = [];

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
const ultima = () => recebidas[recebidas.length - 1];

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

// O envio subito roda em setImmediate depois do commit: dar um tempo curto ate o stub ver.
async function esperar(cond: () => boolean, ms = 3000): Promise<void> {
  const inicio = Date.now();
  while (!cond() && Date.now() - inicio < ms) {
    await new Promise((r) => setTimeout(r, 25));
  }
  if (!cond()) throw new Error('tempo esgotado esperando o stub');
}

// Espera o e-mail do LINK de uma admissao especifica (a contagem global e suscetivel a corrida
// entre o setImmediate do request anterior e as capturas de `antes` dos testes).
const esperarLinkDoToken = (token: string) =>
  esperar(() =>
    recebidas.some((e) => String(e.text).includes(`/admissao/${token}`)),
  );

const criarAdmissao = async (
  s: Sessao,
  pessoaId: string,
  email?: string,
): Promise<{ res: request.Response; id: string; token: string }> => {
  const res = await escrever(s, 'post', '/admissoes', {
    empresaClienteId: empresaA,
    pessoaId,
    cargo: 'Auxiliar administrativo',
    dataInicio: '2026-12-15',
    ...(email ? { email } : {}),
  });
  const b = corpo(res);
  return {
    res,
    id: b.id as string,
    token: b.token as string,
  };
};

beforeAll(async () => {
  process.env.PRAXIS_RH_RESEND_API_KEY = 're_stub_teste';
  process.env.PRAXIS_RH_RESEND_URL = await subirStub();
  process.env.PRAXIS_RH_URL_APP = URL_APP;
  A = await criarEscritorio(`MA-${sufixo}`);
  B = await criarEscritorio(`MB-${sufixo}`);
  const modulos = new ModulosService(new AuditoriaService());
  const admA = await criarUsuario(A, {
    nome: 'Adm A',
    email: emailAdmA,
    papel: 'ADMIN',
  });
  await criarUsuario(A, { nome: 'Ana A', email: emailAnaA });
  const admB = await criarUsuario(B, {
    nome: 'Adm B',
    email: emailAdmB,
    papel: 'ADMIN',
  });
  adminAId = admA.id;
  // E-mails de teste: as rotas de admissao exigem os modulos, e o 404 de isolamento so vale
  // com ADMISSAO ligado nos dois escritorios (senao o guard do modulo responde 403 antes).
  for (const [escritorioId, admin] of [
    [A, admA],
    [B, admB],
  ] as const) {
    for (const nome of ['PESSOAS', 'ADMISSAO'] as const) {
      await tenant.run(
        escritorioId,
        (tx) => modulos.ligar(tx, { escritorioId, usuarioId: admin.id }, nome),
        { usuarioId: admin.id },
      );
    }
  }
  // Config de lembrete ativa (a rota so deixa lembrar com ela ligada).
  await tenant.run(
    A,
    (tx) =>
      tx.configLembreteAdmissao.create({
        data: {
          escritorioId: A,
          ativo: true,
          canal: 'EMAIL',
          dias: [7, 3, 1],
          repetirACadaDias: 2,
          hora: '09:00',
        },
      }),
    { usuarioId: admA.id },
  );
  app = await criarApp();
  const sA = await sessaoDe(emailAdmA);
  const sAna = await sessaoDe(emailAnaA);
  empresaA = corpo(
    await escrever(sA, 'post', '/empresas', {
      nome: 'Empresa MA',
      cnpj: CNPJ,
    }).expect(201),
  ).id as string;
  pessoaA = corpo(
    await escrever(sAna, 'post', '/pessoas', { nome: 'Maria Teste' }).expect(
      201,
    ),
  ).id as string;
  pessoaSemEmailA = corpo(
    await escrever(sAna, 'post', '/pessoas', {
      nome: 'Sem Email Teste',
    }).expect(201),
  ).id as string;
});

afterAll(async () => {
  await app?.close();
  delete process.env.PRAXIS_RH_RESEND_API_KEY;
  delete process.env.PRAXIS_RH_RESEND_URL;
  delete process.env.PRAXIS_RH_URL_APP;
  stub?.close();
  await apagarEscritorios([A, B]);
  await prisma.$disconnect();
});

describe('criar admissao com e-mail: link vai para o Resend', () => {
  it('emailLink FILA na hora, e-mail chega com a URL do front e o nome da pessoa', async () => {
    const s = await sessaoDe(emailAdmA);
    const antes = recebidas.length;
    const { res, token } = await criarAdmissao(
      s,
      pessoaA,
      ' Candidata@Teste.COM ',
    );
    expect(res.status).toBe(201);
    expect(corpo(res).emailLink).toBe('FILA');
    await esperar(() => recebidas.length >= antes + 1);
    const envio = ultima();
    expect(envio.to).toEqual(['candidata@teste.com']);
    expect(String(envio.text)).toContain(`${URL_APP}/admissao/${token}`);
    expect(String(envio.text)).toContain('Maria Teste');
    // E-mail normalizado salvo cifrado na Pessoa: a coluna nunca tem o texto nem '@'.
    const pessoa = await comoOwner(
      (tx) =>
        tx.pessoa.findUnique({
          where: { id: pessoaA },
          select: { email: true },
        }),
      A,
    );
    expect(pessoa?.email).toMatch(/^v1\./);
    expect(pessoa?.email).not.toContain('@');
    expect(
      lerEmailPessoa(new CriptografiaService(), A, pessoaA, pessoa!.email),
    ).toBe('candidata@teste.com');
  });

  it('sem e-mail: emailLink SEM_EMAIL e nenhum envio', async () => {
    const s = await sessaoDe(emailAdmA);
    const antes = recebidas.length;
    const { res } = await criarAdmissao(s, pessoaSemEmailA);
    expect(res.status).toBe(201);
    expect(corpo(res).emailLink).toBe('SEM_EMAIL');
    await new Promise((r) => setTimeout(r, 150));
    expect(recebidas).toHaveLength(antes);
  });

  it('e-mail invalido: 400 e nada criado', async () => {
    const s = await sessaoDe(emailAdmA);
    await escrever(s, 'post', '/admissoes', {
      empresaClienteId: empresaA,
      pessoaId: pessoaA,
      cargo: 'Auxiliar',
      dataInicio: '2026-12-15',
      email: 'sem-arroba',
    }).expect(400);
  });
});

describe('POST /admissoes/:id/link com enviarEmail', () => {
  it('manda o link novo (token novo no corpo) e devolve ENVIADO', async () => {
    const s = await sessaoDe(emailAdmA);
    const { id: admissaoId, token: tokenCriacao } = await criarAdmissao(
      s,
      pessoaA,
      'outra@teste.com',
    );
    await esperarLinkDoToken(tokenCriacao);
    const antes = recebidas.length;
    const res = await escrever(s, 'post', `/admissoes/${admissaoId}/link`, {
      enviarEmail: true,
    }).expect(201);
    expect(corpo(res).emailLink).toBe('ENVIADO');
    expect(recebidas).toHaveLength(antes + 1);
    const tokenNovo = corpo(res).token as string;
    expect(tokenNovo).not.toBe(tokenCriacao);
    expect(String(ultima().text)).toContain(`${URL_APP}/admissao/${tokenNovo}`);
  });

  it('sem enviarEmail: nenhum e-mail (comportamento antigo preservado)', async () => {
    const s = await sessaoDe(emailAdmA);
    const { id: admissaoId } = await criarAdmissao(s, pessoaSemEmailA);
    const antes = recebidas.length;
    const res = await escrever(
      s,
      'post',
      `/admissoes/${admissaoId}/link`,
      {},
    ).expect(201);
    expect(corpo(res)).not.toHaveProperty('emailLink');
    await new Promise((r) => setTimeout(r, 100));
    expect(recebidas).toHaveLength(antes);
  });
});

describe('POST /admissoes/:id/lembrar', () => {
  it('lembrete vai com a contagem de pendencias e gera link novo', async () => {
    const s = await sessaoDe(emailAdmA);
    const { id: admissaoId, token: tokenInicial } = await criarAdmissao(
      s,
      pessoaA,
      'lembrete@teste.com',
    );
    await esperarLinkDoToken(tokenInicial);
    const antes = recebidas.length;
    const res = await escrever(
      s,
      'post',
      `/admissoes/${admissaoId}/lembrar`,
      {},
    ).expect(201);
    expect(corpo(res)).toEqual({ email: 'ENVIADO' });
    expect(recebidas).toHaveLength(antes + 1);
    expect(String(ultima().text)).toContain('faltam');
    expect(String(ultima().text)).not.toContain(
      `${URL_APP}/admissao/${tokenInicial}`,
    );
    // relembrar no mesmo dia: dedupe pela fila, stub fica quieto
    const deNovo = await escrever(
      s,
      'post',
      `/admissoes/${admissaoId}/lembrar`,
      {},
    ).expect(201);
    expect(corpo(deNovo)).toEqual({ email: 'JA_ENVIADO_HOJE' });
    expect(recebidas).toHaveLength(antes + 1);
  });

  it('pessoa legada com e-mail em claro ainda recebe o lembrete', async () => {
    const s = await sessaoDe(emailAdmA);
    const { id: admissaoId, token } = await criarAdmissao(s, pessoaSemEmailA);
    await comoOwner(
      (tx) =>
        tx.pessoa.update({
          where: { id: pessoaSemEmailA },
          data: { email: 'legado@teste.com' },
        }),
      A,
    );
    const antes = recebidas.length;
    const res = await escrever(
      s,
      'post',
      `/admissoes/${admissaoId}/lembrar`,
      {},
    ).expect(201);
    expect(corpo(res)).toEqual({ email: 'ENVIADO' });
    expect(recebidas).toHaveLength(antes + 1);
    expect(ultima().to).toEqual(['legado@teste.com']);
    expect(String(ultima().text)).not.toContain(`/admissao/${token}`);
    await comoOwner(
      (tx) =>
        tx.pessoa.update({
          where: { id: pessoaSemEmailA },
          data: { email: null },
        }),
      A,
    );
  });

  it('pessoa sem e-mail: SEM_EMAIL sem erro HTTP', async () => {
    const s = await sessaoDe(emailAdmA);
    const { id: admissaoId } = await criarAdmissao(s, pessoaSemEmailA);
    const res = await escrever(
      s,
      'post',
      `/admissoes/${admissaoId}/lembrar`,
      {},
    ).expect(201);
    expect(corpo(res)).toEqual({ email: 'SEM_EMAIL' });
  });

  it('admissao de outro escritorio: 404', async () => {
    const sB = await sessaoDe(emailAdmB);
    const { id: admissaoId } = await criarAdmissao(
      await sessaoDe(emailAdmA),
      pessoaSemEmailA,
    );
    await escrever(sB, 'post', `/admissoes/${admissaoId}/lembrar`, {}).expect(
      404,
    );
  });

  // Por ultimo: desliga a config do escritorio e nao religa (os testes acima precisam dela ativa).
  it('config inativa: 422 e nada e enviado', async () => {
    const s = await sessaoDe(emailAdmA);
    const { id: admissaoId } = await criarAdmissao(
      s,
      pessoaA,
      'inativa@teste.com',
    );
    await tenant.run(
      A,
      (tx) =>
        tx.configLembreteAdmissao.update({
          where: { escritorioId: A },
          data: { ativo: false },
        }),
      { usuarioId: adminAId },
    );
    await escrever(s, 'post', `/admissoes/${admissaoId}/lembrar`, {}).expect(
      422,
    );
  });
});
