import { randomUUID } from 'node:crypto';
import { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { AuditoriaService } from '../src/auditoria/auditoria.service';
import { ModulosService } from '../src/modulos/modulos.service';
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

// HTTP real: rotas de empresas e modelos, papel e modulo, isolamento entre escritorios.
const modulos = new ModulosService(new AuditoriaService());
const sufixo = randomUUID().slice(0, 8);
const emailAdmA = `adm-a-${sufixo}@escritorio.com`;
const emailAnaA = `ana-a-${sufixo}@escritorio.com`;
const emailAdmB = `adm-b-${sufixo}@escritorio.com`;
const emailAdmD = `adm-d-${sufixo}@escritorio.com`;

let A: string;
let B: string;
let D: string;
let admA: UsuarioTeste;
let admB: UsuarioTeste;
let app: NestExpressApplication;

type Sessao = { cookie: string; csrf: string };

async function sessaoDe(email: string): Promise<Sessao> {
  const res = await login(app, email).expect(200);
  return { cookie: cookiesSessao(res), csrf: csrfDe(res) };
}

const ler = (s: Sessao, caminho: string): request.Test =>
  request(app.getHttpServer()).get(caminho).set('Cookie', s.cookie);

const escrever = (
  s: Sessao,
  metodo: 'post' | 'put',
  caminho: string,
  corpo?: unknown,
): request.Test =>
  request(app.getHttpServer())
    [metodo](caminho)
    .set('Cookie', s.cookie)
    .set('Origin', ORIGEM_TESTE)
    .set('x-csrf-token', s.csrf)
    .send(corpo as object);

// Liga/desliga o modulo pelo service, sob o contexto do escritorio, como a rota de modulos faria.
const ligar = (
  escritorioId: string,
  admin: UsuarioTeste,
  modulo: 'PESSOAS' | 'ADMISSAO',
) =>
  tenant.run(
    escritorioId,
    (tx) => modulos.ligar(tx, { escritorioId, usuarioId: admin.id }, modulo),
    { usuarioId: admin.id },
  );

// Corpo de resposta JSON: o supertest tipa body como any; a leitura confere o formato.
const idDe = (r: { body: unknown }): string => (r.body as { id: string }).id;

const CORPO_EMPRESA = {
  nome: 'Empresa Teste Ltda',
  cnpj: '11.222.333/0001-81',
};

beforeAll(async () => {
  A = await criarEscritorio(`EA-${sufixo}`);
  B = await criarEscritorio(`EB-${sufixo}`);
  D = await criarEscritorio(`ED-${sufixo}`);
  admA = await criarUsuario(A, {
    nome: 'Adm A',
    email: emailAdmA,
    papel: 'ADMIN',
  });
  await criarUsuario(A, { nome: 'Ana A', email: emailAnaA, papel: 'ANALISTA' });
  admB = await criarUsuario(B, {
    nome: 'Adm B',
    email: emailAdmB,
    papel: 'ADMIN',
  });
  await criarUsuario(D, {
    nome: 'Adm D',
    email: emailAdmD,
    papel: 'ADMIN',
  });
  for (const [esc, adm] of [
    [A, admA],
    [B, admB],
  ] as const) {
    await ligar(esc, adm, 'PESSOAS');
    await ligar(esc, adm, 'ADMISSAO');
  }
  app = await criarApp();
});

afterAll(async () => {
  await app.close();
  await apagarEscritorios([A, B, D]);
  await prisma.$disconnect();
});

describe('autenticacao e modulo nas rotas de empresas', () => {
  it('sem cookie: 401', async () => {
    await request(app.getHttpServer()).get('/empresas').expect(401);
  });

  it('escritorio sem modulo ADMISSAO: 403 com a mensagem do modulo', async () => {
    const s = await sessaoDe(emailAdmD);
    const r = await ler(s, '/empresas').expect(403);
    expect(r.body).toEqual({
      statusCode: 403,
      message: 'Modulo nao contratado',
    });
  });
});

describe('POST /empresas', () => {
  it('ANALISTA: 403 (papel)', async () => {
    const s = await sessaoDe(emailAnaA);
    const r = await escrever(s, 'post', '/empresas', CORPO_EMPRESA).expect(403);
    expect(r.body).toEqual(
      expect.objectContaining({ message: 'Forbidden resource' }),
    );
  });

  it('POST com cookie e sem x-csrf-token: 403 (CSRF)', async () => {
    const s = await sessaoDe(emailAdmA);
    await request(app.getHttpServer())
      .post('/empresas')
      .set('Cookie', s.cookie)
      .set('Origin', ORIGEM_TESTE)
      .send(CORPO_EMPRESA)
      .expect(403);
  });

  it('ADMIN: 201 com EmpresaDto, CNPJ so digitos, e modelo padrao com 7 itens', async () => {
    const s = await sessaoDe(emailAdmA);
    const r = await escrever(s, 'post', '/empresas', CORPO_EMPRESA).expect(201);
    expect(Object.keys(r.body as object).sort()).toEqual([
      'cnpj',
      'criadoEm',
      'id',
      'nome',
    ]);
    expect(r.body).toMatchObject({
      nome: 'Empresa Teste Ltda',
      cnpj: '11222333000181',
    });
    const trilha = await tenant.run(A, (tx) =>
      tx.auditoria.findMany({ where: { alvo: `EmpresaCliente:${idDe(r)}` } }),
    );
    expect(trilha.map((l) => [l.acao, l.usuarioId])).toEqual([
      ['CRIOU', admA.id],
    ]);
    const modelo = await ler(s, `/empresas/${idDe(r)}/modelo`).expect(200);
    expect(modelo.body).toEqual([
      { tipo: 'RG_CNH', obrigatorio: true },
      { tipo: 'CPF', obrigatorio: true },
      { tipo: 'COMPROVANTE_RESIDENCIA', obrigatorio: true },
      { tipo: 'FOTO_3X4', obrigatorio: false },
      { tipo: 'CTPS', obrigatorio: true },
      { tipo: 'TITULO_ELEITOR', obrigatorio: false },
      { tipo: 'CERTIDAO', obrigatorio: true },
    ]);
  });

  it('CNPJ com digito errado: 422 sem ecoar o valor', async () => {
    const s = await sessaoDe(emailAdmA);
    const r = await escrever(s, 'post', '/empresas', {
      nome: 'Outra',
      cnpj: '11222333000182',
    }).expect(422);
    expect(r.body).toEqual({
      statusCode: 422,
      message: 'cnpj invalido',
      error: 'Unprocessable Entity',
    });
  });

  it('CNPJ repetido no escritorio: 409', async () => {
    const s = await sessaoDe(emailAdmA);
    await escrever(s, 'post', '/empresas', CORPO_EMPRESA).expect(409);
  });

  it('nome so com espacos: 400; nome com espacos nas pontas e salvo sem eles', async () => {
    const s = await sessaoDe(emailAdmA);
    await escrever(s, 'post', '/empresas', {
      nome: '   ',
      cnpj: '45723174000110',
    }).expect(400);
    const r = await escrever(s, 'post', '/empresas', {
      nome: '  Com Espaco  ',
      cnpj: '45723174000110',
    }).expect(201);
    expect((r.body as { nome: string }).nome).toBe('Com Espaco');
  });

  it('campo fora da lista (escritorioId no corpo): 400', async () => {
    const s = await sessaoDe(emailAdmA);
    await escrever(s, 'post', '/empresas', {
      ...CORPO_EMPRESA,
      cnpj: '11444777000161',
      escritorioId: B,
    }).expect(400);
  });
});

describe('GET /empresas e /empresas/:id (isolamento e paginacao)', () => {
  let empresaA: string;
  let empresaB: string;

  beforeAll(async () => {
    const sa = await sessaoDe(emailAdmA);
    empresaA = idDe(
      await escrever(sa, 'post', '/empresas', {
        nome: 'Empresa Listada',
        cnpj: '60.701.190/0001-04',
      }).expect(201),
    );
    const sb = await sessaoDe(emailAdmB);
    empresaB = idDe(
      await escrever(sb, 'post', '/empresas', {
        nome: 'Empresa B',
        cnpj: '33.000.167/0001-01',
      }).expect(201),
    );
  });

  it('lista so as empresas do proprio escritorio', async () => {
    const sa = await sessaoDe(emailAdmA);
    const r = await ler(sa, '/empresas').expect(200);
    const ids = (r.body as { itens: { id: string }[] }).itens.map((e) => e.id);
    expect(ids).toContain(empresaA);
    expect(ids).not.toContain(empresaB);
    expect((r.body as { total: number }).total).toBe(ids.length);
  });

  it('detalhe de empresa de outro escritorio: 404', async () => {
    const sa = await sessaoDe(emailAdmA);
    const r = await ler(sa, `/empresas/${empresaB}`).expect(404);
    expect(r.body).toEqual(
      expect.objectContaining({ message: 'nao encontrado' }),
    );
  });

  it('paginacao: limite 51 e id que nao e UUID: 400', async () => {
    const sa = await sessaoDe(emailAdmA);
    await ler(sa, '/empresas?limite=51').expect(400);
    await ler(sa, '/empresas/nao-e-uuid').expect(400);
  });

  it('paginacao: limite 1 devolve 1 item e o total do escritorio', async () => {
    const sa = await sessaoDe(emailAdmA);
    const r = await ler(sa, '/empresas?limite=1&pagina=1').expect(200);
    expect((r.body as { itens: unknown[] }).itens).toHaveLength(1);
    const pagina2 = await ler(sa, '/empresas?limite=1&pagina=2').expect(200);
    const total = (r.body as { total: number }).total;
    expect(total).toBeGreaterThanOrEqual(2);
    expect((pagina2.body as { total: number }).total).toBe(total);
    expect((pagina2.body as { itens: { id: string }[] }).itens).toHaveLength(1);
    expect((pagina2.body as { itens: { id: string }[] }).itens[0].id).not.toBe(
      (r.body as { itens: { id: string }[] }).itens[0].id,
    );
  });
});

describe('modelo da empresa', () => {
  let empresaId: string;

  beforeAll(async () => {
    const sa = await sessaoDe(emailAdmA);
    empresaId = idDe(
      await escrever(sa, 'post', '/empresas', {
        nome: 'Modelo',
        cnpj: '11444777000161',
      }).expect(201),
    );
  });

  it('ANALISTA le o modelo (200) mas nao substitui (403)', async () => {
    const sana = await sessaoDe(emailAnaA);
    await ler(sana, `/empresas/${empresaId}/modelo`).expect(200);
    await escrever(sana, 'put', `/empresas/${empresaId}/modelo`, {
      itens: [{ tipo: 'CPF', obrigatorio: true }],
    }).expect(403);
  });

  it('ADMIN substitui: 200 com a lista salva, e a leitura devolve a mesma lista', async () => {
    const sa = await sessaoDe(emailAdmA);
    const itens = [
      { tipo: 'CPF', obrigatorio: true },
      { tipo: 'FOTO_3X4', obrigatorio: false },
    ];
    const r = await escrever(sa, 'put', `/empresas/${empresaId}/modelo`, {
      itens,
    }).expect(200);
    expect(r.body).toEqual(itens);
    const lido = await ler(sa, `/empresas/${empresaId}/modelo`).expect(200);
    expect(lido.body).toEqual(itens);
    const trilha = await tenant.run(A, (tx) =>
      tx.auditoria.findMany({ where: { acao: 'ALTEROU' } }),
    );
    expect(trilha).toHaveLength(1);
    expect(trilha[0].usuarioId).toBe(admA.id);
    expect(trilha[0].alvo).toMatch(/^ModeloDocumentos:/);
  });

  it('dois PUT simultaneos do mesmo modelo: os dois 200, em serie, e fica uma lista valida', async () => {
    const sa = await sessaoDe(emailAdmA);
    const lista = [
      { tipo: 'CPF', obrigatorio: true },
      { tipo: 'CTPS', obrigatorio: true },
    ];
    const respostas = await Promise.all(
      [0, 1, 2].map(() =>
        escrever(sa, 'put', `/empresas/${empresaId}/modelo`, {
          itens: lista,
        }),
      ),
    );
    expect(respostas.map((r) => r.status)).toEqual([200, 200, 200]);
    const lido = await ler(sa, `/empresas/${empresaId}/modelo`).expect(200);
    expect(lido.body).toEqual(lista);
  });

  it('tipo repetido: 422; tipo fora do padrao: 400; modelo de empresa inexistente: 404', async () => {
    const sa = await sessaoDe(emailAdmA);
    await escrever(sa, 'put', `/empresas/${empresaId}/modelo`, {
      itens: [
        { tipo: 'CPF', obrigatorio: true },
        { tipo: 'CPF', obrigatorio: false },
      ],
    }).expect(422);
    await escrever(sa, 'put', `/empresas/${empresaId}/modelo`, {
      itens: [{ tipo: 'cpf', obrigatorio: true }],
    }).expect(400);
    await escrever(sa, 'put', `/empresas/${randomUUID()}/modelo`, {
      itens: [{ tipo: 'CPF', obrigatorio: true }],
    }).expect(404);
  });
});
