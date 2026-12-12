import { randomUUID } from 'node:crypto';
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
} from './auth-fixtures';

// HTTP real + RLS direta: PATCH /vinculos/:id registra alteracao contratual, GET historico e na-data.
const sufixo = randomUUID().slice(0, 8);
const emailAdmA = `adm-a-${sufixo}@escritorio.com`;
const emailAnaA = `ana-a-${sufixo}@escritorio.com`;
const emailAdmB = `adm-b-${sufixo}@escritorio.com`;
const modulos = new ModulosService(new AuditoriaService());
const FALHA = 'FALHA_INJETADA';
const CNPJ = () => String(Math.floor(Math.random() * 1e14)).padStart(14, '0');

let A: string;
let B: string;
let app: NestExpressApplication;
let usuarioA: string;
let usuarioB: string;
let empresaA: string;
let empresaB: string;
let sessaoAdmA: { cookie: string; csrf: string };
let sessaoAnaA: { cookie: string; csrf: string };
let sessaoAdmB: { cookie: string; csrf: string };
type AlteracaoRecibo = {
  campo: string;
  valorAnterior: string | null;
  valorNovo: string | null;
  vigenteDesde: string;
};
type ReciboPatch = {
  id: string;
  cargo: string;
  situacao: string;
  area: string | null;
  alteracoes: AlteracaoRecibo[];
};

// Corpo da resposta tipado: o supertest devolve body como any.
const corpo = <T = unknown>(r: { body: unknown }): T => r.body as T;

let V1: string; // cargo Analista/Fiscal; depois Pleno (06-01) e Senior (09-01)
let V2: string; // falha injetada
let V3: string; // concorrencia
let V4: string; // area com vigencia passada
let V5: string; // tres campos de uma vez
let V6: string; // mesmo valor e vigencias invalidas
let GESTOR: string;

async function sessaoDe(email: string) {
  const res = await login(app, email).expect(200);
  return { cookie: cookiesSessao(res), csrf: csrfDe(res) };
}

const patch = (
  s: { cookie: string; csrf: string },
  id: string,
  corpo: object,
) =>
  request(app.getHttpServer())
    .patch(`/vinculos/${id}`)
    .set('Cookie', s.cookie)
    .set('Origin', ORIGEM_TESTE)
    .set('x-csrf-token', s.csrf)
    .send(corpo);

const get = (s: { cookie: string }, caminho: string) =>
  request(app.getHttpServer()).get(caminho).set('Cookie', s.cookie);

async function criarVinculo(
  escritorioId: string,
  criadoPorId: string,
  empresaClienteId: string,
  cargo: string,
  area: string | null = 'Fiscal',
): Promise<string> {
  const id = randomUUID();
  const pessoaId = randomUUID();
  await tenant.run(escritorioId, async (tx) => {
    await tx.pessoa.create({
      data: { id: pessoaId, escritorioId, nome: `P ${cargo}` },
    });
    await tx.vinculo.create({
      data: {
        id,
        escritorioId,
        pessoaId,
        empresaClienteId,
        cargo,
        area,
        dataAdmissao: new Date('2026-01-05T00:00:00Z'),
        criadoPorId,
      },
    });
  });
  return id;
}

async function cargoNoBanco(
  escritorioId: string,
  id: string,
): Promise<string | null> {
  const linha = await tenant.run(escritorioId, (tx) =>
    tx.vinculo.findFirst({
      where: { id, escritorioId },
      select: { cargo: true },
    }),
  );
  return linha?.cargo ?? null;
}

async function eventosNoBanco(escritorioId: string, vinculoId: string) {
  return tenant.run(escritorioId, (tx) =>
    tx.vinculoAlteracao.findMany({
      where: { escritorioId, vinculoId },
      orderBy: [{ sequencia: 'asc' }],
    }),
  );
}

beforeAll(async () => {
  A = await criarEscritorio(`VA-${sufixo}`);
  B = await criarEscritorio(`VB-${sufixo}`);
  usuarioA = (
    await criarUsuario(A, { nome: 'Adm A', email: emailAdmA, papel: 'ADMIN' })
  ).id;
  await criarUsuario(A, { nome: 'Ana A', email: emailAnaA, papel: 'ANALISTA' });
  usuarioB = (
    await criarUsuario(B, { nome: 'Adm B', email: emailAdmB, papel: 'ADMIN' })
  ).id;
  for (const escritorio of [A, B]) {
    await tenant.run(escritorio, (tx) =>
      modulos.ligar(
        tx,
        { escritorioId: escritorio, usuarioId: null },
        'PESSOAS',
      ),
    );
  }
  empresaA = randomUUID();
  empresaB = randomUUID();
  await tenant.run(A, (tx) =>
    tx.empresaCliente.create({
      data: { id: empresaA, escritorioId: A, nome: 'EA', cnpj: CNPJ() },
    }),
  );
  await tenant.run(B, (tx) =>
    tx.empresaCliente.create({
      data: { id: empresaB, escritorioId: B, nome: 'EB', cnpj: CNPJ() },
    }),
  );
  V1 = await criarVinculo(A, usuarioA, empresaA, 'Analista');
  V2 = await criarVinculo(A, usuarioA, empresaA, 'Analista');
  V3 = await criarVinculo(A, usuarioA, empresaA, 'Analista');
  V4 = await criarVinculo(A, usuarioA, empresaA, 'Analista', 'Fiscal');
  V5 = await criarVinculo(A, usuarioA, empresaA, 'Analista', 'Fiscal');
  V6 = await criarVinculo(A, usuarioA, empresaA, 'Analista', null);
  GESTOR = await criarVinculo(A, usuarioA, empresaA, 'Gestor', null);
  app = await criarApp();
  sessaoAdmA = await sessaoDe(emailAdmA);
  sessaoAnaA = await sessaoDe(emailAnaA);
  sessaoAdmB = await sessaoDe(emailAdmB);
});

afterAll(async () => {
  await comoOwner(async (tx) => {
    await tx.$executeRawUnsafe(
      'DROP TRIGGER IF EXISTS falha_injetada_teste ON "VinculoAlteracao"',
    );
    await tx.$executeRawUnsafe(
      'DROP FUNCTION IF EXISTS falha_injetada_teste()',
    );
  });
  await app?.close();
  await apagarEscritorios([A, B]);
  await prisma.$disconnect();
});

describe('PATCH /vinculos/:id: cargo como evento e recibo', () => {
  it('cargo alterado grava evento e o recibo traz o vinculo e a alteracao', async () => {
    const r = await patch(sessaoAdmA, V1, {
      cargo: 'Pleno',
      vigenteDesde: '2026-06-01',
    }).expect(200);
    expect(corpo(r)).toMatchObject({
      id: V1,
      cargo: 'Pleno',
      situacao: 'ATIVO',
      area: 'Fiscal',
    });
    expect(corpo<ReciboPatch>(r).alteracoes).toEqual([
      expect.objectContaining({
        campo: 'CARGO',
        valorAnterior: 'Analista',
        valorNovo: 'Pleno',
        vigenteDesde: '2026-06-01',
      }),
    ]);
  });

  it('historico mostra o evento', async () => {
    const r = await get(sessaoAdmA, `/vinculos/${V1}/historico`).expect(200);
    expect(corpo(r)).toEqual([
      expect.objectContaining({
        campo: 'CARGO',
        valorAnterior: 'Analista',
        valorNovo: 'Pleno',
        vigenteDesde: '2026-06-01',
      }),
    ]);
  });

  it('o mesmo valor nao grava evento e nao da erro', async () => {
    const r = await patch(sessaoAdmA, V6, { cargo: 'Analista' }).expect(200);
    expect(corpo<ReciboPatch>(r).alteracoes).toEqual([]);
    const h = await get(sessaoAdmA, `/vinculos/${V6}/historico`).expect(200);
    expect(corpo(h)).toEqual([]);
  });

  it('tres campos de uma vez = tres eventos, na ordem CARGO, AREA, GESTOR', async () => {
    const r = await patch(sessaoAdmA, V5, {
      cargo: 'Senior',
      area: 'Contabil',
      gestorVinculoId: GESTOR,
      vigenteDesde: '2026-06-15',
    }).expect(200);
    expect(
      corpo<ReciboPatch>(r).alteracoes.map((a: { campo: string }) => a.campo),
    ).toEqual(['CARGO', 'AREA', 'GESTOR']);
    expect(corpo<ReciboPatch>(r).alteracoes[2]).toMatchObject({
      valorAnterior: null,
      valorNovo: GESTOR,
    });
  });

  it('vigencia passada valida (area, antes de qualquer evento de area)', async () => {
    const r = await patch(sessaoAdmA, V4, {
      area: 'Contabil',
      vigenteDesde: '2026-03-01',
    }).expect(200);
    expect(corpo<ReciboPatch>(r).alteracoes).toEqual([
      expect.objectContaining({
        campo: 'AREA',
        valorAnterior: 'Fiscal',
        valorNovo: 'Contabil',
        vigenteDesde: '2026-03-01',
      }),
    ]);
  });

  it('vigencia no futuro = 400, nada gravado', async () => {
    await patch(sessaoAdmA, V6, {
      cargo: 'Gerente',
      vigenteDesde: '2999-01-01',
    }).expect(400);
    expect(await cargoNoBanco(A, V6)).toBe('Analista');
    expect(await eventosNoBanco(A, V6)).toEqual([]);
  });

  it('vigencia anterior a admissao = 400', async () => {
    await patch(sessaoAdmA, V6, {
      cargo: 'Gerente',
      vigenteDesde: '2025-12-31',
    }).expect(400);
  });

  it('vigencia anterior a ultima do mesmo campo = 422, nada gravado', async () => {
    await patch(sessaoAdmA, V5, {
      cargo: 'Gerente',
      vigenteDesde: '2026-06-10',
    }).expect(422);
    expect(await cargoNoBanco(A, V5)).toBe('Senior');
    expect(await eventosNoBanco(A, V5)).toHaveLength(3);
  });
});

describe('GET /vinculos/:id/na-data', () => {
  beforeAll(async () => {
    await patch(sessaoAdmA, V1, {
      cargo: 'Senior',
      vigenteDesde: '2026-09-01',
    }).expect(200);
  });

  it('antes e depois de cada alteracao, o valor e o da data', async () => {
    const valorEm = async (data: string) =>
      corpo<{ cargo: string }>(
        await get(sessaoAdmA, `/vinculos/${V1}/na-data?data=${data}`).expect(
          200,
        ),
      ).cargo;
    expect(await valorEm('2026-05-31')).toBe('Analista');
    expect(await valorEm('2026-06-01')).toBe('Pleno');
    expect(await valorEm('2026-08-31')).toBe('Pleno');
    expect(await valorEm('2026-09-01')).toBe('Senior');
    expect(await valorEm('2026-12-31')).toBe('Senior');
  });

  it('historico de V1 vem em ordem de vigencia', async () => {
    const r = await get(sessaoAdmA, `/vinculos/${V1}/historico`).expect(200);
    expect(
      corpo<{ vigenteDesde: string }[]>(r).map((e) => e.vigenteDesde),
    ).toEqual(['2026-06-01', '2026-09-01']);
  });

  it('data anterior a admissao, invalida ou inexistente = 400', async () => {
    await get(sessaoAdmA, `/vinculos/${V1}/na-data?data=2026-01-04`).expect(
      400,
    );
    await get(sessaoAdmA, `/vinculos/${V1}/na-data?data=abc`).expect(400);
    await get(sessaoAdmA, `/vinculos/${V1}/na-data?data=2026-02-30`).expect(
      400,
    );
    await get(sessaoAdmA, `/vinculos/${V1}/na-data`).expect(400);
  });
});

describe('isolamento e papeis', () => {
  it('escritorio B recebe 404 nos dois GET e no PATCH do vinculo de A', async () => {
    await get(sessaoAdmB, `/vinculos/${V1}/historico`).expect(404);
    await get(sessaoAdmB, `/vinculos/${V1}/na-data?data=2026-07-01`).expect(
      404,
    );
    await patch(sessaoAdmB, V1, { cargo: 'Hack' }).expect(404);
    expect(await cargoNoBanco(A, V1)).toBe('Senior');
  });

  it('ANALISTA do mesmo escritorio le o historico', async () => {
    await get(sessaoAnaA, `/vinculos/${V1}/historico`).expect(200);
  });

  it('a auditoria registra o PATCH sem valor de campo', async () => {
    const n = await tenant.run(A, (tx) =>
      tx.auditoria.count({
        where: { escritorioId: A, acao: 'ALTEROU', alvo: `Vinculo:${V1}` },
      }),
    );
    expect(n).toBeGreaterThanOrEqual(2);
    const linhas = await tenant.run(A, (tx) =>
      tx.auditoria.findMany({
        where: { escritorioId: A, alvo: `Vinculo:${V1}` },
      }),
    );
    expect(JSON.stringify(linhas)).not.toMatch(/Pleno|Senior|Analista/);
  });
});

describe('RLS e privilegios de VinculoAlteracao (papel praxis_rh_app)', () => {
  it('sem contexto de tenant nao ve nenhum evento', async () => {
    expect(await prisma.vinculoAlteracao.count()).toBe(0);
  });

  it('com contexto de B nao ve os eventos de A', async () => {
    const linhas = await tenant.run(B, (tx) =>
      tx.vinculoAlteracao.findMany({ where: { vinculoId: V1 } }),
    );
    expect(linhas).toEqual([]);
  });

  it('INSERT com escritorioId de A sob contexto de B e barrado', async () => {
    await expect(
      tenant.run(B, (tx) =>
        tx.vinculoAlteracao.create({
          data: {
            escritorioId: A,
            vinculoId: V1,
            campo: 'CARGO',
            vigenteDesde: new Date('2026-06-01T00:00:00Z'),
            criadoPorId: usuarioA,
          },
        }),
      ),
    ).rejects.toThrow();
  });

  it('INSERT de evento de vinculo de A com escritorio B e barrado pela FK composta', async () => {
    await expect(
      tenant.run(B, (tx) =>
        tx.vinculoAlteracao.create({
          data: {
            escritorioId: B,
            vinculoId: V1,
            campo: 'CARGO',
            vigenteDesde: new Date('2026-06-01T00:00:00Z'),
            criadoPorId: usuarioB,
          },
        }),
      ),
    ).rejects.toThrow();
  });

  it('UPDATE direto do papel app e negado', async () => {
    await expect(
      tenant.run(A, (tx) =>
        tx.vinculoAlteracao.updateMany({
          where: { vinculoId: V1 },
          data: { valorNovo: 'adulterado' },
        }),
      ),
    ).rejects.toThrow(/permission denied/);
  });

  it('campo fora de CARGO, AREA e GESTOR e barrado pelo CHECK', async () => {
    await expect(
      tenant.run(A, (tx) =>
        tx.vinculoAlteracao.create({
          data: {
            escritorioId: A,
            vinculoId: V1,
            campo: 'SALARIO',
            vigenteDesde: new Date('2026-06-01T00:00:00Z'),
            criadoPorId: usuarioA,
          },
        }),
      ),
    ).rejects.toThrow();
  });

  it('DELETE direto do papel app e negado', async () => {
    await expect(
      tenant.run(A, (tx) =>
        tx.vinculoAlteracao.deleteMany({ where: { vinculoId: V1 } }),
      ),
    ).rejects.toThrow(/permission denied/);
  });
});

describe('falha no meio do PATCH', () => {
  beforeAll(async () => {
    await comoOwner(async (tx) => {
      await tx.$executeRawUnsafe(
        `CREATE OR REPLACE FUNCTION falha_injetada_teste() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'falha injetada no teste'; END $$`,
      );
      await tx.$executeRawUnsafe(
        `CREATE TRIGGER falha_injetada_teste BEFORE INSERT ON "VinculoAlteracao" FOR EACH ROW WHEN (NEW."valorNovo" = '${FALHA}') EXECUTE FUNCTION falha_injetada_teste()`,
      );
    });
  });

  it('erro no INSERT do evento desfaz o UPDATE do cargo e nao grava nada', async () => {
    const r = await patch(sessaoAdmA, V2, {
      cargo: FALHA,
      vigenteDesde: '2026-06-01',
    });
    expect(r.status).toBeGreaterThanOrEqual(500);
    expect(await cargoNoBanco(A, V2)).toBe('Analista');
    expect(await eventosNoBanco(A, V2)).toEqual([]);
  });
});

describe('concorrencia no mesmo vinculo', () => {
  it('dois PATCH de cargo ao mesmo tempo terminam encadeados', async () => {
    const [r1, r2] = await Promise.all([
      patch(sessaoAdmA, V3, { cargo: 'Pleno', vigenteDesde: '2026-06-01' }),
      patch(sessaoAdmA, V3, { cargo: 'Senior', vigenteDesde: '2026-06-01' }),
    ]);
    expect(r1.status).toBe(200);
    expect(r2.status).toBe(200);
    const eventos = await eventosNoBanco(A, V3);
    expect(eventos).toHaveLength(2);
    expect(eventos[0].valorAnterior).toBe('Analista');
    expect(eventos[1].valorAnterior).toBe(eventos[0].valorNovo);
    expect(await cargoNoBanco(A, V3)).toBe(eventos[1].valorNovo);
  });
});

describe('revisao 2: papeis, AREA e GESTOR por HTTP, desligamento e lock', () => {
  let V7: string; // lock
  let V8: string; // ANALISTA
  let V9: string; // AREA e GESTOR
  let V10: string; // desligamento

  beforeAll(async () => {
    V7 = await criarVinculo(A, usuarioA, empresaA, 'Analista');
    V8 = await criarVinculo(A, usuarioA, empresaA, 'Analista');
    V9 = await criarVinculo(A, usuarioA, empresaA, 'Analista', 'Fiscal');
    V10 = await criarVinculo(A, usuarioA, empresaA, 'Analista');
  });

  it('ANALISTA altera cargo e grava o evento (comportamento atual preservado)', async () => {
    const r = await patch(sessaoAnaA, V8, {
      cargo: 'Pleno',
      vigenteDesde: '2026-06-01',
    }).expect(200);
    expect(corpo<ReciboPatch>(r).alteracoes).toHaveLength(1);
  });

  it('AREA e GESTOR: historico e valor na data via HTTP', async () => {
    await patch(sessaoAdmA, V9, {
      area: 'Contabil',
      vigenteDesde: '2026-03-01',
    }).expect(200);
    await patch(sessaoAdmA, V9, {
      gestorVinculoId: GESTOR,
      vigenteDesde: '2026-04-01',
    }).expect(200);
    const h = await get(sessaoAdmA, `/vinculos/${V9}/historico`).expect(200);
    expect(
      corpo<{ campo: string; valorNovo: string | null }[]>(h).map((e) => [
        e.campo,
        e.valorNovo,
      ]),
    ).toEqual([
      ['AREA', 'Contabil'],
      ['GESTOR', GESTOR],
    ]);
    const naData = async (data: string) =>
      corpo<{ area: string | null; gestorVinculoId: string | null }>(
        await get(sessaoAdmA, `/vinculos/${V9}/na-data?data=${data}`).expect(
          200,
        ),
      );
    expect(await naData('2026-02-28')).toMatchObject({
      area: 'Fiscal',
      gestorVinculoId: null,
    });
    expect(await naData('2026-03-31')).toMatchObject({
      area: 'Contabil',
      gestorVinculoId: null,
    });
    expect(await naData('2026-04-01')).toMatchObject({
      area: 'Contabil',
      gestorVinculoId: GESTOR,
    });
  });

  it('GESTOR com vigencia anterior a ultima do gestor = 422', async () => {
    await patch(sessaoAdmA, V9, {
      gestorVinculoId: null,
      vigenteDesde: '2026-03-15',
    }).expect(422);
    expect(await eventosNoBanco(A, V9)).toHaveLength(2);
  });

  it('vigencia posterior ao desligamento = 400; igual ao desligamento = 200', async () => {
    await patch(sessaoAdmA, V10, { dataDesligamento: '2026-07-01' }).expect(
      200,
    );
    await patch(sessaoAdmA, V10, {
      cargo: 'Pleno',
      vigenteDesde: '2026-07-02',
    }).expect(400);
    expect(await cargoNoBanco(A, V10)).toBe('Analista');
    await patch(sessaoAdmA, V10, {
      cargo: 'Pleno',
      vigenteDesde: '2026-07-01',
    }).expect(200);
  });

  it('lock de verdade: com a primeira transacao segurando FOR NO KEY UPDATE, a segunda falha em NOWAIT', async () => {
    let liberar!: () => void;
    const segurar = new Promise<void>((r) => (liberar = r));
    let travada!: () => void;
    const sinal = new Promise<void>((r) => (travada = r));
    const primeira = tenant.run(A, async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "Vinculo" WHERE "id" = ${V7} AND "escritorioId" = ${A} FOR NO KEY UPDATE`;
      travada();
      await segurar;
    });
    await sinal;
    try {
      await expect(
        tenant.run(
          A,
          (tx) =>
            tx.$queryRaw`SELECT "id" FROM "Vinculo" WHERE "id" = ${V7} AND "escritorioId" = ${A} FOR NO KEY UPDATE NOWAIT`,
        ),
      ).rejects.toThrow(/could not obtain lock|55P03/);
    } finally {
      liberar();
      await primeira;
    }
  });

  it('o papel app insere evento sem GRANT extra de sequencia (a identidade basta)', async () => {
    const r = await patch(sessaoAdmA, V7, {
      cargo: 'Pleno',
      vigenteDesde: '2026-06-01',
    }).expect(200);
    expect(corpo<ReciboPatch>(r).alteracoes).toHaveLength(1);
    const linhas = await eventosNoBanco(A, V7);
    expect(linhas[0].sequencia).toBeDefined();
  });
});
