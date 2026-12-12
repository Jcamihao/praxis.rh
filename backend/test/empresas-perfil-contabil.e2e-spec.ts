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
} from './auth-fixtures';

// HTTP real: PUT /empresas/:id/perfil-contabil. Papel, isolamento, convencao, auditoria, recibo.
const sufixo = randomUUID().slice(0, 8);
const emailAdmA = `adm-a-${sufixo}@escritorio.com`;
const emailAnaA = `ana-a-${sufixo}@escritorio.com`;
const emailAdmB = `adm-b-${sufixo}@escritorio.com`;

let A: string;
let B: string;
let app: NestExpressApplication;
let empresaA: string;
let empresaA2: string;
let empresaB: string;
let convencaoA: string;
let convencaoA2: string;
let convencaoB: string;

const modulos = new ModulosService(new AuditoriaService());

type Sessao = { cookie: string; csrf: string };
type Perfil = {
  regimeTributario: string | null;
  grauRisco: number | null;
  fap: string | null;
  convencaoPadraoId: string | null;
};

const SEM_PERFIL: Perfil = {
  regimeTributario: null,
  grauRisco: null,
  fap: null,
  convencaoPadraoId: null,
};

async function sessaoDe(email: string): Promise<Sessao> {
  const res = await login(app, email).expect(200);
  return { cookie: cookiesSessao(res), csrf: csrfDe(res) };
}

const ler = (s: Sessao, caminho: string) =>
  request(app.getHttpServer()).get(caminho).set('Cookie', s.cookie);

const atualizar = (s: Sessao, empresaId: string, corpo: unknown) =>
  request(app.getHttpServer())
    .put(`/empresas/${empresaId}/perfil-contabil`)
    .set('Cookie', s.cookie)
    .set('Origin', ORIGEM_TESTE)
    .set('x-csrf-token', s.csrf)
    .send(corpo as object);

// Corpo da resposta tipado: o supertest devolve body como any.
const corpo = <T>(r: { body: unknown }): T => r.body as T;

const cnpjAleatorio = () =>
  String(Math.floor(Math.random() * 1e14)).padStart(14, '0');

async function criarEmpresa(escritorioId: string): Promise<string> {
  const id = randomUUID();
  await tenant.run(escritorioId, (tx) =>
    tx.empresaCliente.create({
      data: { id, escritorioId, nome: 'Empresa Perfil', cnpj: cnpjAleatorio() },
    }),
  );
  return id;
}

async function criarConvencao(
  escritorioId: string,
  empresaClienteId: string,
): Promise<string> {
  const id = randomUUID();
  await tenant.run(escritorioId, (tx) =>
    tx.convencaoFolha.create({
      data: {
        id,
        escritorioId,
        empresaClienteId,
        nome: 'Convencao de teste',
        de: new Date('2026-01-01T00:00:00Z'),
        parametros: {},
      },
    }),
  );
  return id;
}

async function perfilNoBanco(
  escritorioId: string,
  id: string,
): Promise<Perfil> {
  const linha = await tenant.run(escritorioId, (tx) =>
    tx.empresaCliente.findFirst({
      where: { id, escritorioId },
      select: {
        regimeTributario: true,
        grauRisco: true,
        fap: true,
        convencaoPadraoId: true,
      },
    }),
  );
  if (!linha) throw new Error('empresa sumiu no teste');
  return {
    regimeTributario: linha.regimeTributario,
    grauRisco: linha.grauRisco,
    fap: linha.fap?.toFixed(4) ?? null,
    convencaoPadraoId: linha.convencaoPadraoId,
  };
}

async function contarAlteracoes(
  escritorioId: string,
  id: string,
): Promise<number> {
  return tenant.run(escritorioId, (tx) =>
    tx.auditoria.count({
      where: { escritorioId, acao: 'ALTEROU', alvo: `EmpresaCliente:${id}` },
    }),
  );
}

beforeAll(async () => {
  A = await criarEscritorio(`PA-${sufixo}`);
  B = await criarEscritorio(`PB-${sufixo}`);
  await criarUsuario(A, { nome: 'Adm A', email: emailAdmA, papel: 'ADMIN' });
  await criarUsuario(A, { nome: 'Ana A', email: emailAnaA, papel: 'ANALISTA' });
  await criarUsuario(B, { nome: 'Adm B', email: emailAdmB, papel: 'ADMIN' });
  empresaA = await criarEmpresa(A);
  empresaA2 = await criarEmpresa(A);
  empresaB = await criarEmpresa(B);
  convencaoA = await criarConvencao(A, empresaA);
  convencaoA2 = await criarConvencao(A, empresaA2);
  convencaoB = await criarConvencao(B, empresaB);
  for (const escritorio of [A, B]) {
    for (const modulo of ['PESSOAS', 'ADMISSAO'] as const) {
      await tenant.run(escritorio, (tx) =>
        modulos.ligar(
          tx,
          { escritorioId: escritorio, usuarioId: null },
          modulo,
        ),
      );
    }
  }
  app = await criarApp();
});

afterAll(async () => {
  await app?.close();
  await apagarEscritorios([A, B]);
  await prisma.$disconnect();
});

describe('PUT /empresas/:id/perfil-contabil: papel e isolamento', () => {
  it('ADMIN grava e o recibo bate com o banco', async () => {
    const s = await sessaoDe(emailAdmA);
    const r = await atualizar(s, empresaA, {
      regimeTributario: 'SIMPLES',
      grauRisco: 2,
      fap: '1.2345',
    }).expect(200);
    const esperado = {
      regimeTributario: 'SIMPLES',
      grauRisco: 2,
      fap: '1.2345',
      convencaoPadraoId: null,
    };
    expect(r.body).toEqual(esperado);
    expect(await perfilNoBanco(A, empresaA)).toEqual(esperado);
  });

  it('ANALISTA: 403 e nada muda', async () => {
    const antes = await perfilNoBanco(A, empresaA);
    const s = await sessaoDe(emailAnaA);
    await atualizar(s, empresaA, { grauRisco: 3 }).expect(403);
    expect(await perfilNoBanco(A, empresaA)).toEqual(antes);
  });

  it('escritorio B nao ve nem altera empresa do A: 404 e nada muda', async () => {
    const antes = await perfilNoBanco(A, empresaA);
    const s = await sessaoDe(emailAdmB);
    await atualizar(s, empresaA, { grauRisco: 3 }).expect(404);
    await ler(s, `/empresas/${empresaA}`).expect(404);
    expect(await perfilNoBanco(A, empresaA)).toEqual(antes);
  });

  it('o escritorio B continua mexendo na propria empresa', async () => {
    const s = await sessaoDe(emailAdmB);
    await atualizar(s, empresaB, { grauRisco: 1 }).expect(200);
  });
});

describe('convencao padrao', () => {
  it('convencao da propria empresa: 200', async () => {
    const s = await sessaoDe(emailAdmA);
    const r = await atualizar(s, empresaA, {
      convencaoPadraoId: convencaoA,
    }).expect(200);
    expect(corpo<Perfil>(r).convencaoPadraoId).toBe(convencaoA);
  });

  it('convencao de outra empresa do mesmo escritorio: 422', async () => {
    const s = await sessaoDe(emailAdmA);
    const r = await atualizar(s, empresaA, {
      convencaoPadraoId: convencaoA2,
    }).expect(422);
    expect(corpo<{ message: string }>(r).message).toBe('convencao invalida');
  });

  it('convencao de outro escritorio: 422', async () => {
    const s = await sessaoDe(emailAdmA);
    const r = await atualizar(s, empresaA, {
      convencaoPadraoId: convencaoB,
    }).expect(422);
    expect(corpo<{ message: string }>(r).message).toBe('convencao invalida');
  });
});

describe('auditoria', () => {
  it('registra ALTEROU na mudanca e nao registra quando nada muda', async () => {
    const s = await sessaoDe(emailAdmA);
    const id = empresaA2;
    const antes = await contarAlteracoes(A, id);
    await atualizar(s, id, { regimeTributario: 'OUTRO' }).expect(200);
    expect(await contarAlteracoes(A, id)).toBe(antes + 1);
    await atualizar(s, id, { regimeTributario: 'OUTRO' }).expect(200);
    expect(await contarAlteracoes(A, id)).toBe(antes + 1);
  });
});

describe('null e recibo', () => {
  it('null limpa o campo e os outros ficam', async () => {
    const s = await sessaoDe(emailAdmA);
    await atualizar(s, empresaA, { fap: '1.2345', grauRisco: 2 }).expect(200);
    const r = await atualizar(s, empresaA, { grauRisco: null }).expect(200);
    expect(corpo<Perfil>(r).grauRisco).toBeNull();
    expect(corpo<Perfil>(r).fap).toBe('1.2345');
    expect((await perfilNoBanco(A, empresaA)).grauRisco).toBeNull();
  });

  it('GET /empresas/:id mostra o perfil; sem perfil, campos nulos', async () => {
    const s = await sessaoDe(emailAdmA);
    const comPerfil = await ler(s, `/empresas/${empresaA}`).expect(200);
    expect(corpo<{ perfilContabil: Perfil }>(comPerfil).perfilContabil).toEqual(
      {
        regimeTributario: 'SIMPLES',
        grauRisco: null,
        fap: '1.2345',
        convencaoPadraoId: convencaoA,
      },
    );
    const sEmpresaSemPerfil = await ler(s, `/empresas/${empresaA2}`).expect(
      200,
    );
    expect(
      corpo<{ perfilContabil: Perfil }>(sEmpresaSemPerfil).perfilContabil,
    ).toEqual({
      ...SEM_PERFIL,
      regimeTributario: 'OUTRO',
    });
  });

  it('listagem GET /empresas nao traz o perfil', async () => {
    const s = await sessaoDe(emailAdmA);
    const r = await ler(s, '/empresas').expect(200);
    const item = corpo<{ itens: Record<string, unknown>[] }>(r).itens.find(
      (i) => i.id === empresaA,
    );
    expect(item).toBeDefined();
    expect(item).not.toHaveProperty('perfilContabil');
  });
});

describe('validacao do corpo', () => {
  it.each([
    ['fap com 5 casas', { fap: '1.23456' }],
    ['fap numerico com 5 casas', { fap: 1.23456 }],
    ['fap abaixo de 0,5', { fap: '0.4999' }],
    ['fap acima de 2', { fap: '2.0001' }],
    ['grauRisco 0', { grauRisco: 0 }],
    ['grauRisco 4', { grauRisco: 4 }],
    ['regime invalido', { regimeTributario: 'LUCRO_REAL' }],
    ['convencao que nao e uuid', { convencaoPadraoId: 'abc' }],
    ['corpo vazio', {}],
    ['campo fora da lista', { nome: 'Outro nome' }],
  ])('%s: 400', async (_nome, corpo) => {
    const s = await sessaoDe(emailAdmA);
    await atualizar(s, empresaA, corpo).expect(400);
  });
});

describe('concorrencia', () => {
  it('campos disjuntos em PUTs simultaneos: os dois valores ficam gravados (10 pares)', async () => {
    const s = await sessaoDe(emailAdmA);
    for (let i = 0; i < 10; i++) {
      const id = await criarEmpresa(A);
      await Promise.all([
        atualizar(s, id, { grauRisco: 1 }).expect(200),
        atualizar(s, id, { fap: '2' }).expect(200),
      ]);
      const final = await perfilNoBanco(A, id);
      expect(final.grauRisco).toBe(1);
      expect(final.fap).toBe('2.0000');
    }
  });

  it('mesmo valor em PUTs simultaneos: so um altera e audita (10 pares)', async () => {
    const s = await sessaoDe(emailAdmA);
    for (let i = 0; i < 10; i++) {
      const id = await criarEmpresa(A);
      const antes = await contarAlteracoes(A, id);
      await Promise.all([
        atualizar(s, id, { grauRisco: 2 }).expect(200),
        atualizar(s, id, { grauRisco: 2 }).expect(200),
      ]);
      expect(await contarAlteracoes(A, id)).toBe(antes + 1);
    }
  });

  it('dois PUTs com o perfil inteiro terminam com um dos dois conjuntos', async () => {
    const s = await sessaoDe(emailAdmA);
    const id = empresaA2;
    const x = { regimeTributario: 'SIMPLES', grauRisco: 1, fap: '0.5000' };
    const y = { regimeTributario: 'OUTRO', grauRisco: 3, fap: '2.0000' };
    await Promise.all([
      atualizar(s, id, x).expect(200),
      atualizar(s, id, y).expect(200),
    ]);
    const final = await perfilNoBanco(A, id);
    expect([
      { ...x, convencaoPadraoId: null },
      { ...y, convencaoPadraoId: null },
    ]).toContainEqual(final);
  });
});

describe('RLS: papel app sem filtro de escritorio nao alcanca a empresa de outro', () => {
  it('UPDATE e SELECT ... FOR NO KEY UPDATE do escritorio B na empresa do A: 0 linhas', async () => {
    const antes = await perfilNoBanco(A, empresaA);
    const alteradas = await tenant.run(
      B,
      (tx) =>
        tx.$executeRaw`UPDATE "EmpresaCliente" SET "grauRisco" = 3 WHERE "id" = ${empresaA}`,
    );
    const travadas = await tenant.run(
      B,
      (tx) =>
        tx.$queryRaw`SELECT "id" FROM "EmpresaCliente" WHERE "id" = ${empresaA} FOR NO KEY UPDATE`,
    );
    expect(alteradas).toBe(0);
    expect(travadas).toEqual([]);
    expect(await perfilNoBanco(A, empresaA)).toEqual(antes);
  });
});

describe('papel app: coluna fora do grant', () => {
  it('UPDATE direto em nome continua negado ao papel do app', async () => {
    await expect(
      prisma.$executeRaw`UPDATE "EmpresaCliente" SET "nome" = 'x' WHERE "id" = ${empresaA}`,
    ).rejects.toThrow(/permission denied/i);
  });
});

describe('CHECK do banco recusa valor fora do contrato', () => {
  it.each([
    [
      'fap acima de 2',
      (id: string) =>
        tenant.run(
          A,
          (tx) =>
            tx.$executeRaw`UPDATE "EmpresaCliente" SET "fap" = 2.0001 WHERE "id" = ${id}`,
        ),
    ],
    [
      'grauRisco 4',
      (id: string) =>
        tenant.run(
          A,
          (tx) =>
            tx.$executeRaw`UPDATE "EmpresaCliente" SET "grauRisco" = 4 WHERE "id" = ${id}`,
        ),
    ],
    [
      'regime fora da lista',
      (id: string) =>
        tenant.run(
          A,
          (tx) =>
            tx.$executeRaw`UPDATE "EmpresaCliente" SET "regimeTributario" = 'LUCRO' WHERE "id" = ${id}`,
        ),
    ],
  ])('%s: CHECK viola', async (_nome, gravar) => {
    await expect(gravar(empresaA)).rejects.toThrow(/check constraint/i);
  });
});
