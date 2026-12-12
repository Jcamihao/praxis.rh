import { createHash, randomUUID } from 'node:crypto';
import { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { AuditoriaService } from '../src/auditoria/auditoria.service';
import { ModulosService } from '../src/modulos/modulos.service';
import { apagarEscritorios, comoOwner } from './acesso-owner';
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

// HTTP real: rotas de admissao, link do candidato, modulo ADMISSAO, papel, CSRF e isolamento.
const modulos = new ModulosService(new AuditoriaService());
const sufixo = randomUUID().slice(0, 8);
const emailAdmA = `adm-a-${sufixo}@escritorio.com`;
const emailAnaA = `ana-a-${sufixo}@escritorio.com`;
const emailAdmB = `adm-b-${sufixo}@escritorio.com`;
const emailAdmD = `adm-d-${sufixo}@escritorio.com`;
const TOKEN_RE = /^[A-Za-z0-9_-]{43}$/;
const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const SETE_DIAS_MS = 7 * 24 * 60 * 60 * 1000;
const TOLERANCIA_MS = 60 * 1000;
const CNPJ = '11.222.333/0001-81';

let A: string;
let B: string;
let D: string;
let admA: UsuarioTeste;
let admB: UsuarioTeste;
let app: NestExpressApplication;
let empresaA: string;
let empresaB: string;
let pessoaA: string;
let pessoaB: string;
let admissaoA: string;
let tokenA: string;

type Sessao = { cookie: string; csrf: string };
type Corpo = Record<string, unknown>;
const corpo = (r: { body: unknown }): Corpo => r.body as Corpo;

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
  corpoEnviado?: unknown,
): request.Test =>
  request(app.getHttpServer())
    [metodo](caminho)
    .set('Cookie', s.cookie)
    .set('Origin', ORIGEM_TESTE)
    .set('x-csrf-token', s.csrf)
    .send(corpoEnviado as object);

const ligar = (
  escritorioId: string,
  admin: UsuarioTeste,
  nome: 'PESSOAS' | 'ADMISSAO',
) =>
  tenant.run(
    escritorioId,
    (tx) => modulos.ligar(tx, { escritorioId, usuarioId: admin.id }, nome),
    { usuarioId: admin.id },
  );

const hashDe = (token: string) =>
  createHash('sha256').update(token).digest('hex');

// Links de uma admissao, lidos como owner (o app nao le o hash de outro escritorio).
const linksDe = (escritorioId: string, admissaoId: string) =>
  comoOwner(
    (tx) =>
      tx.linkCandidato.findMany({
        where: { admissaoId },
        orderBy: { criadoEm: 'asc' },
      }),
    escritorioId,
  );

const comoAdmissaoDetalhe = (escritorioId: string, id: string) =>
  comoOwner((tx) => tx.admissao.findUnique({ where: { id } }), escritorioId);

beforeAll(async () => {
  A = await criarEscritorio(`HA-${sufixo}`);
  B = await criarEscritorio(`HB-${sufixo}`);
  D = await criarEscritorio(`HD-${sufixo}`);
  admA = await criarUsuario(A, {
    nome: 'Adm A',
    email: emailAdmA,
    papel: 'ADMIN',
  });
  await criarUsuario(A, { nome: 'Ana A', email: emailAnaA });
  admB = await criarUsuario(B, {
    nome: 'Adm B',
    email: emailAdmB,
    papel: 'ADMIN',
  });
  await criarUsuario(D, { nome: 'Adm D', email: emailAdmD, papel: 'ADMIN' });
  await ligar(A, admA, 'PESSOAS');
  await ligar(A, admA, 'ADMISSAO');
  await ligar(B, admB, 'PESSOAS');
  await ligar(B, admB, 'ADMISSAO');
  app = await criarApp();

  const sA = await sessaoDe(emailAdmA);
  const sAna = await sessaoDe(emailAnaA);
  const sB = await sessaoDe(emailAdmB);
  empresaA = corpo(
    await escrever(sA, 'post', '/empresas', {
      nome: 'Empresa A',
      cnpj: CNPJ,
    }).expect(201),
  ).id as string;
  empresaB = corpo(
    await escrever(sB, 'post', '/empresas', {
      nome: 'Empresa B',
      cnpj: CNPJ,
    }).expect(201),
  ).id as string;
  pessoaA = corpo(
    await escrever(sAna, 'post', '/pessoas', { nome: 'Maria Teste' }).expect(
      201,
    ),
  ).id as string;
  pessoaB = corpo(
    await escrever(sB, 'post', '/pessoas', { nome: 'Carlos de B' }).expect(201),
  ).id as string;
});

afterAll(async () => {
  await app.close();
  await apagarEscritorios([A, B, D]);
  await prisma.$disconnect();
});

const CORPO_ADMISSAO = (): Corpo => ({
  empresaClienteId: empresaA,
  pessoaId: pessoaA,
  cargo: 'Auxiliar administrativo',
  dataInicio: '2026-12-15',
});

describe('autenticacao, modulo e CSRF em POST /admissoes', () => {
  it('sem cookie: 401', async () => {
    await request(app.getHttpServer())
      .post('/admissoes')
      .send(CORPO_ADMISSAO())
      .expect(401);
  });

  it('escritorio sem modulo ADMISSAO: 403 com a mensagem do modulo', async () => {
    const s = await sessaoDe(emailAdmD);
    const r = await escrever(s, 'post', '/admissoes', CORPO_ADMISSAO()).expect(
      403,
    );
    expect(r.body).toEqual({
      statusCode: 403,
      message: 'Modulo nao contratado',
    });
  });

  it('sem x-csrf-token: 403', async () => {
    const s = await sessaoDe(emailAdmA);
    await request(app.getHttpServer())
      .post('/admissoes')
      .set('Cookie', s.cookie)
      .set('Origin', ORIGEM_TESTE)
      .send(CORPO_ADMISSAO())
      .expect(403);
  });
});

describe('POST /admissoes', () => {
  it('201 com id, token (43 caracteres) e linkExpiraEm em 7 dias; o token nao fica em claro no banco', async () => {
    const s = await sessaoDe(emailAdmA);
    const r = await escrever(s, 'post', '/admissoes', CORPO_ADMISSAO()).expect(
      201,
    );
    expect(Object.keys(corpo(r)).sort()).toEqual([
      'emailLink',
      'id',
      'linkExpiraEm',
      'token',
    ]);
    expect(corpo(r).emailLink).toBe('SEM_EMAIL');
    expect(corpo(r).id).toMatch(UUID_RE);
    tokenA = corpo(r).token as string;
    admissaoA = corpo(r).id as string;
    expect(tokenA).toMatch(TOKEN_RE);
    const expira = Date.parse(corpo(r).linkExpiraEm as string);
    expect(Math.abs(expira - (Date.now() + SETE_DIAS_MS))).toBeLessThan(
      TOLERANCIA_MS,
    );

    const links = await linksDe(A, admissaoA);
    expect(links).toHaveLength(1);
    expect(links[0].hashToken).toBe(hashDe(tokenA));
    expect(JSON.stringify(links)).not.toContain(tokenA);
  });

  it('um documento PENDENTE por item do modelo, com a obrigatoriedade copiada', async () => {
    const s = await sessaoDe(emailAdmA);
    const r = await ler(s, `/admissoes/${admissaoA}`).expect(200);
    const docs = (
      r.body as {
        documentos: { tipo: string; obrigatorio: boolean; status: string }[];
      }
    ).documentos;
    expect(docs).toHaveLength(7);
    expect(docs.every((d) => d.status === 'PENDENTE')).toBe(true);
    expect(docs.find((d) => d.tipo === 'RG_CNH')?.obrigatorio).toBe(true);
    expect(docs.find((d) => d.tipo === 'FOTO_3X4')?.obrigatorio).toBe(false);
  });

  it('ANALISTA tambem cria: 201', async () => {
    const s = await sessaoDe(emailAnaA);
    await escrever(s, 'post', '/admissoes', CORPO_ADMISSAO()).expect(201);
  });

  it('empresa ou pessoa de outro escritorio: 404', async () => {
    const s = await sessaoDe(emailAdmA);
    await escrever(s, 'post', '/admissoes', {
      ...CORPO_ADMISSAO(),
      pessoaId: pessoaB,
    }).expect(404);
    await escrever(s, 'post', '/admissoes', {
      ...CORPO_ADMISSAO(),
      empresaClienteId: empresaB,
    }).expect(404);
  });

  it('data que nao existe: 422 com mensagem fixa; formato errado e campo extra: 400', async () => {
    const s = await sessaoDe(emailAdmA);
    const inexistente = await escrever(s, 'post', '/admissoes', {
      ...CORPO_ADMISSAO(),
      dataInicio: '2026-02-30',
    }).expect(422);
    expect(corpo(inexistente).message).toBe('data invalida');
    await escrever(s, 'post', '/admissoes', {
      ...CORPO_ADMISSAO(),
      dataInicio: '15/12/2026',
    }).expect(400);
    await escrever(s, 'post', '/admissoes', {
      ...CORPO_ADMISSAO(),
      cargo: 'a'.repeat(81),
    }).expect(400);
    await escrever(s, 'post', '/admissoes', {
      ...CORPO_ADMISSAO(),
      escritorioId: B,
    }).expect(400);
  });
});

describe('GET /admissoes/:id', () => {
  it('200 sem token, sem hash e sem texto cifrado; dados da pessoa so com o que existe', async () => {
    const s = await sessaoDe(emailAdmA);
    const r = await ler(s, `/admissoes/${admissaoA}`).expect(200);
    const texto = JSON.stringify(r.body);
    expect(texto).not.toContain(tokenA);
    expect(texto).not.toContain(hashDe(tokenA));
    expect(texto).not.toContain('hashToken');
    expect(texto).not.toContain('v1.');
    expect(r.headers['cache-control']).toBe('no-store');
    expect(corpo(r).pessoa).toEqual({
      id: pessoaA,
      nome: 'Maria Teste',
      cpf: null,
      rg: null,
      nascimento: null,
      endereco: null,
      telefone: null,
    });
  });

  it('outro escritorio: 404 com a mensagem padrao; id invalido: 400', async () => {
    const sB = await sessaoDe(emailAdmB);
    const r = await ler(sB, `/admissoes/${admissaoA}`).expect(404);
    expect(corpo(r).message).toBe('nao encontrado');
    const s = await sessaoDe(emailAdmA);
    await ler(s, '/admissoes/nao-e-uuid').expect(400);
  });
});

describe('GET /admissoes (painel)', () => {
  it('200 com itens e total; pendentes conta obrigatorios e nao traz token', async () => {
    const s = await sessaoDe(emailAdmA);
    const r = await ler(s, '/admissoes?limite=50').expect(200);
    expect(r.headers['cache-control']).toBe('no-store');
    const item = (corpo(r).itens as Corpo[]).find((i) => i.id === admissaoA);
    expect(item).toEqual({
      id: admissaoA,
      empresaNome: 'Empresa A',
      pessoaNome: 'Maria Teste',
      cargo: 'Auxiliar administrativo',
      dataInicio: '2026-12-15',
      status: 'AGUARDANDO_CANDIDATO',
      diasAteInicio: expect.any(Number) as number,
      pendentes: 5,
      paraConferir: 0,
    });
    expect(JSON.stringify(r.body)).not.toContain(tokenA);
  });

  it('filtro por status e limites: status fora da lista e limite 51 dao 400; B nao ve a admissao de A', async () => {
    const s = await sessaoDe(emailAdmA);
    const cancelando = await ler(s, '/admissoes?status=CANCELADA').expect(200);
    expect(corpo(cancelando).itens).toEqual([]);
    await ler(s, '/admissoes?status=FOO').expect(400);
    await ler(s, '/admissoes?limite=51').expect(400);
    const sB = await sessaoDe(emailAdmB);
    const deB = await ler(sB, '/admissoes').expect(200);
    expect(
      (deB.body as { itens: Corpo[] }).itens.some((i) => i.id === admissaoA),
    ).toBe(false);
  });
});

describe('POST /admissoes/:id/link', () => {
  it('201 com token novo; o link anterior fica revogado e o novo vale', async () => {
    const s = await sessaoDe(emailAdmA);
    const r = await escrever(s, 'post', `/admissoes/${admissaoA}/link`).expect(
      201,
    );
    const novo = corpo(r).token as string;
    expect(novo).toMatch(TOKEN_RE);
    expect(novo).not.toBe(tokenA);
    const links = await linksDe(A, admissaoA);
    const antigo = links.find((l) => l.hashToken === hashDe(tokenA));
    expect(antigo?.revogadoEm).not.toBeNull();
    const ativos = links.filter((l) => l.revogadoEm === null);
    expect(ativos.map((l) => l.hashToken)).toEqual([hashDe(novo)]);
    expect(JSON.stringify(links)).not.toContain(novo);
    tokenA = novo;
  });

  it('dois pedidos simultaneos: ambos 201 e exatamente um link ativo', async () => {
    const s = await sessaoDe(emailAdmA);
    const respostas = await Promise.all(
      Array.from({ length: 6 }, () =>
        escrever(s, 'post', `/admissoes/${admissaoA}/link`),
      ),
    );
    expect(respostas.map((r) => r.status)).toEqual(Array(6).fill(201));
    const links = await linksDe(A, admissaoA);
    expect(links.filter((l) => l.revogadoEm === null)).toHaveLength(1);
    tokenA = respostas
      .map((r) => corpo(r).token)
      .find(
        (t) =>
          hashDe(t as string) ===
          links.find((l) => l.revogadoEm === null)?.hashToken,
      ) as string;
  });

  it('admissao de outro escritorio: 404', async () => {
    const sB = await sessaoDe(emailAdmB);
    await escrever(sB, 'post', `/admissoes/${admissaoA}/link`).expect(404);
  });

  it('admissao CANCELADA: 409 com admissao fechada, e nenhum link novo', async () => {
    const s = await sessaoDe(emailAdmA);
    const criada = await escrever(
      s,
      'post',
      '/admissoes',
      CORPO_ADMISSAO(),
    ).expect(201);
    const id = corpo(criada).id as string;
    await comoOwner(
      (tx) =>
        tx.admissao.update({ where: { id }, data: { status: 'CANCELADA' } }),
      A,
    );
    const r = await escrever(s, 'post', `/admissoes/${id}/link`).expect(409);
    expect(corpo(r).message).toBe('admissao fechada');
    const links = await linksDe(A, id);
    expect(links).toHaveLength(1);
    expect(links[0].revogadoEm).toBeNull();
    expect((await comoAdmissaoDetalhe(A, id))?.status).toBe('CANCELADA');
  });
});

describe('auditoria do link', () => {
  it('GEROU_LINK e REVOGOU_LINK gravados, sem token nem hash em nenhuma linha', async () => {
    const linhas = await comoOwner(
      (tx) => tx.auditoria.findMany({ where: { escritorioId: A } }),
      A,
    );
    const acoes = linhas.map((l) => l.acao);
    expect(acoes).toContain('GEROU_LINK');
    expect(acoes).toContain('REVOGOU_LINK');
    const links = await linksDe(A, admissaoA);
    const texto = JSON.stringify(linhas);
    expect(texto).not.toContain(tokenA);
    for (const link of links) expect(texto).not.toContain(link.hashToken);
    const geradas = linhas.filter((l) => l.acao === 'GEROU_LINK');
    expect(
      geradas.every((l) => /^LinkCandidato:[0-9a-f-]{36}$/.test(l.alvo)),
    ).toBe(true);
  });
});

describe('modelo muda depois: admissao ja criada nao muda', () => {
  it('PUT do modelo nao altera os documentos da admissao existente', async () => {
    const sA = await sessaoDe(emailAdmA);
    await escrever(sA, 'put', `/empresas/${empresaA}/modelo`, {
      itens: [{ tipo: 'CPF', obrigatorio: true }],
    }).expect(200);
    const r = await ler(sA, `/admissoes/${admissaoA}`).expect(200);
    expect((corpo(r).documentos as unknown[]).length).toBe(7);
    const nova = await escrever(
      sA,
      'post',
      '/admissoes',
      CORPO_ADMISSAO(),
    ).expect(201);
    const detalhe = await ler(
      sA,
      `/admissoes/${corpo(nova).id as string}`,
    ).expect(200);
    expect((corpo(detalhe).documentos as unknown[]).length).toBe(1);
  });
});
