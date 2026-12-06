import { randomUUID } from 'node:crypto';
import { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { AuditoriaService } from '../src/auditoria/auditoria.service';
import { CriptografiaService } from '../src/criptografia/criptografia.service';
import { ModulosService } from '../src/modulos/modulos.service';
import { PessoasService } from '../src/pessoas/pessoas.service';
import { apagarEscritorios } from './acesso-owner';
import {
  criarApp,
  criarEscritorio,
  criarUsuario,
  csrfDe,
  cookiesSessao,
  login,
  ORIGEM_TESTE,
  prisma,
  tenant,
  type UsuarioTeste,
} from './auth-fixtures';

// HTTP real: rotas de pessoa, modulo PESSOAS, papel, CSRF e isolamento. Nenhuma resposta traz dado cifrado.
const modulos = new ModulosService(new AuditoriaService());
const pessoas = new PessoasService(
  tenant,
  new AuditoriaService(),
  new CriptografiaService(),
);
const sufixo = randomUUID().slice(0, 8);
const emailAnaA = `ana-a-${sufixo}@escritorio.com`;
const emailAdmA = `adm-a-${sufixo}@escritorio.com`;
const emailAdmD = `adm-d-${sufixo}@escritorio.com`;
const emailAdmB = `adm-b-${sufixo}@escritorio.com`;
const CPF = '52998224725';
type Pessoa = { id: string; nome: string };
const corpoDe = <T>(r: { body: unknown }): T => r.body as T;
const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

let A: string;
let B: string;
let D: string;
let anaA: UsuarioTeste;
let admA: UsuarioTeste;
let admB: UsuarioTeste;
let app: NestExpressApplication;

type Sessao = { cookie: string; csrf: string };

async function sessaoDe(email: string): Promise<Sessao> {
  const res = await login(app, email).expect(200);
  return { cookie: cookiesSessao(res), csrf: csrfDe(res) };
}

const escrever = (s: Sessao, caminho: string, corpo?: unknown): request.Test =>
  request(app.getHttpServer())
    .post(caminho)
    .set('Cookie', s.cookie)
    .set('Origin', ORIGEM_TESTE)
    .set('x-csrf-token', s.csrf)
    .send(corpo as object);

// Liga o modulo pelo service, sob o contexto do escritorio, como a rota de modulos faria.
const ligar = (escritorioId: string, admin: UsuarioTeste) =>
  tenant.run(
    escritorioId,
    (tx) => modulos.ligar(tx, { escritorioId, usuarioId: admin.id }, 'PESSOAS'),
    { usuarioId: admin.id },
  );

beforeAll(async () => {
  A = await criarEscritorio(`PA-${sufixo}`);
  B = await criarEscritorio(`PB-${sufixo}`);
  D = await criarEscritorio(`PD-${sufixo}`);
  anaA = await criarUsuario(A, { nome: 'Ana A', email: emailAnaA });
  admA = await criarUsuario(A, {
    nome: 'Adm A',
    email: emailAdmA,
    papel: 'ADMIN',
  });
  admB = await criarUsuario(B, {
    nome: 'Adm B',
    email: emailAdmB,
    papel: 'ADMIN',
  });
  await criarUsuario(D, { nome: 'Adm D', email: emailAdmD, papel: 'ADMIN' });
  await ligar(A, admA);
  await ligar(B, admB);
  app = await criarApp();
});

afterAll(async () => {
  await app.close();
  await apagarEscritorios([A, B, D]);
  await prisma.$disconnect();
});

describe('autenticacao e modulo nas rotas de pessoa', () => {
  it('sem cookie: 401', async () => {
    await request(app.getHttpServer())
      .post('/pessoas')
      .send({ nome: 'X' })
      .expect(401);
  });

  it('escritorio sem modulo PESSOAS: 403 com a mensagem do modulo', async () => {
    const s = await sessaoDe(emailAdmD);
    const r = await escrever(s, '/pessoas', { nome: 'Maria Teste' }).expect(
      403,
    );
    expect(r.body).toEqual({
      statusCode: 403,
      message: 'Modulo nao contratado',
    });
    const busca = await escrever(s, '/pessoas/buscar', { termo: '' }).expect(
      403,
    );
    expect(busca.body).toEqual({
      statusCode: 403,
      message: 'Modulo nao contratado',
    });
  });
});

describe('POST /pessoas', () => {
  it('ANALISTA cria: 201 com so id e nome, e auditoria CRIOU Pessoa', async () => {
    const s = await sessaoDe(emailAnaA);
    const r = await escrever(s, '/pessoas', { nome: 'Maria Teste' }).expect(
      201,
    );
    const criada = corpoDe<Pessoa>(r);
    expect(Object.keys(criada).sort()).toEqual(['id', 'nome']);
    expect(criada.nome).toBe('Maria Teste');
    expect(criada.id).toMatch(UUID_RE);
    const trilha = await tenant.run(A, (tx) =>
      tx.auditoria.findMany({ where: { alvo: `Pessoa:${criada.id}` } }),
    );
    expect(trilha.map((l) => l.acao)).toEqual(['CRIOU']);
    expect(trilha[0].usuarioId).toBe(anaA.id);
  });

  it('POST com cookie e sem x-csrf-token: 403 (CSRF)', async () => {
    const s = await sessaoDe(emailAnaA);
    await request(app.getHttpServer())
      .post('/pessoas')
      .set('Cookie', s.cookie)
      .set('Origin', ORIGEM_TESTE)
      .send({ nome: 'Sem CSRF' })
      .expect(403);
  });

  it('nome vazio, com 121 caracteres ou campo extra: 400', async () => {
    const s = await sessaoDe(emailAnaA);
    await escrever(s, '/pessoas', { nome: '   ' }).expect(400);
    await escrever(s, '/pessoas', { nome: 'a'.repeat(121) }).expect(400);
    await escrever(s, '/pessoas', { nome: 'Maria', escritorioId: B }).expect(
      400,
    );
  });
});

describe('POST /pessoas/buscar', () => {
  it('o termo vai no corpo e acha a pessoa sem acento e sem caixa', async () => {
    const s = await sessaoDe(emailAnaA);
    const criada = await escrever(s, '/pessoas', {
      nome: 'José da Conceição',
    }).expect(201);
    const r = await escrever(s, '/pessoas/buscar', { termo: 'JOSE' }).expect(
      200,
    );
    expect(r.body).toEqual(
      expect.arrayContaining([
        { id: corpoDe<Pessoa>(criada).id, nome: 'José da Conceição' },
      ]),
    );
  });

  it('termo vazio devolve lista (no máximo 50)', async () => {
    const s = await sessaoDe(emailAnaA);
    const r = await escrever(s, '/pessoas/buscar', { termo: '' }).expect(200);
    expect(Array.isArray(r.body)).toBe(true);
    expect(corpoDe<unknown[]>(r).length).toBeLessThanOrEqual(50);
  });

  it('termo com mais de 120 caracteres: 400', async () => {
    const s = await sessaoDe(emailAnaA);
    await escrever(s, '/pessoas/buscar', { termo: 'a'.repeat(121) }).expect(
      400,
    );
  });

  it('não acha pessoa de outro escritório', async () => {
    const sB = await sessaoDe(emailAdmB);
    await escrever(sB, '/pessoas', { nome: 'Carlos So De B' }).expect(201);
    const sA = await sessaoDe(emailAnaA);
    const r = await escrever(sA, '/pessoas/buscar', {
      termo: 'carlos so de b',
    }).expect(200);
    expect(r.body).toEqual([]);
  });
});

describe('nenhuma resposta traz dado cifrado nem CPF', () => {
  it('pessoa com dados salvos: busca não devolve cpf, rg, nascimento, endereco, telefone, v1. nem o CPF', async () => {
    const id = (await pessoas.criar(A, anaA.id, 'Dados Sigilosos')).id;
    await tenant.run(A, (tx) =>
      pessoas.salvarDados(tx, A, id, {
        cpf: CPF,
        rg: '12.345.678-9',
        nascimento: '1990-05-17',
        endereco: 'Rua Exemplo, 100, Centro',
        telefone: '11999990000',
      }),
    );
    const s = await sessaoDe(emailAnaA);
    const r = await escrever(s, '/pessoas/buscar', {
      termo: 'dados sigilosos',
    }).expect(200);
    expect(r.body).toEqual([{ id, nome: 'Dados Sigilosos' }]);
    const texto = JSON.stringify(r.body);
    for (const chave of ['cpf', 'rg', 'nascimento', 'endereco', 'telefone']) {
      expect(texto).not.toContain(`"${chave}"`);
    }
    expect(texto).not.toContain('v1.');
    expect(texto).not.toContain(CPF);
  });
});
