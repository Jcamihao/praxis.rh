import { randomUUID } from 'node:crypto';
import { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { AuditoriaService } from '../src/auditoria/auditoria.service';
import { somarMeses } from '../src/ferias/regras';
import { ModulosService } from '../src/modulos/modulos.service';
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

// HTTP real + RLS direta: desligamento em estabilidade de maternidade (item 9 dos conectores).
const sufixo = randomUUID().slice(0, 8);
const emailAdmA = `adm-a-${sufixo}@escritorio.com`;
const emailAnaA = `ana-a-${sufixo}@escritorio.com`;
const emailAdmB = `adm-b-${sufixo}@escritorio.com`;
const modulos = new ModulosService(new AuditoriaService());
const MOTIVO = 'motivo da justa causa: falta grave comprovada em processo';
const MOTIVO_10 = '1234567890';
const MSG_ESTABILIDADE = 'vinculo em estabilidade de maternidade';
const MSG_MOTIVO = 'motivo da justa causa obrigatorio';
const CNPJ = () => String(Math.floor(Math.random() * 1e14)).padStart(14, '0');
const PAPEL_APP = 'praxis_rh_app';

// Dia civil de Sao Paulo deslocado em dias (AAAA-MM-DD).
function diaSP(deslocamento: number): string {
  const hoje = new Date().toLocaleDateString('en-CA', {
    timeZone: 'America/Sao_Paulo',
  });
  const d = new Date(`${hoje}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + deslocamento);
  return d.toISOString().slice(0, 10);
}

let A: string;
let B: string;
let app: NestExpressApplication;
let usuarioA: string;
let empresaA: string;
let sessaoAdmA: { cookie: string; csrf: string };
let sessaoAnaA: { cookie: string; csrf: string };
let sessaoAdmB: { cookie: string; csrf: string };

// Vinculos de teste (cada um com a sua licenca, para nao contaminar outro caso).
let JANELA: string; // licenca 01/03 a 30/04/2026: janela ate 30/09/2026
let FORA: string; // mesma licenca; desliga em 01/10/2026 (um dia depois)
let CANCELADA: string; // licenca cancelada: libera
let PEDIDA: string; // licenca pedida (pendente): nao bloqueia
let OUTRO_TIPO: string; // atestado: nao bloqueia
let CARGO: string; // desligamento + cargo na janela: nada gravado
let REABRIR: string; // desligado com justa causa, depois reaberto
let ATOMICO: string; // falha injetada no INSERT da excecao
let CONC: string; // dois PATCH paralelos de desligamento
let HOJE: string; // licenca cobrindo hoje (em estabilidade agora)
let SEM_EXCECAO: string; // desligamento limpo fora da janela, sem excecao

type Sessao = { cookie: string; csrf: string };

// Corpo tipado da resposta: o supertest devolve body como any.
const corpo = <T>(r: { body: unknown }): T => r.body as T;
type CorpoPatch = {
  statusCode?: number;
  message?: string;
  estabilidadeAte?: string;
  excecao?: { id: string; tipo: string; janelaFim: string };
  dataDesligamento?: string | null;
};
type ExcecaoLida = {
  motivo: string;
  tipo: string;
  janelaFim: string;
  dataDesligamento: string;
};

async function sessaoDe(email: string): Promise<Sessao> {
  const res = await login(app, email).expect(200);
  return { cookie: cookiesSessao(res), csrf: csrfDe(res) };
}

const patch = (s: Sessao, id: string, corpo: object) =>
  request(app.getHttpServer())
    .patch(`/vinculos/${id}`)
    .set('Cookie', s.cookie)
    .set('Origin', ORIGEM_TESTE)
    .set('x-csrf-token', s.csrf)
    .send(corpo);

const post = (s: Sessao, caminho: string, corpo: object = {}) =>
  request(app.getHttpServer())
    .post(caminho)
    .set('Cookie', s.cookie)
    .set('Origin', ORIGEM_TESTE)
    .set('x-csrf-token', s.csrf)
    .send(corpo);

async function ok<T extends { status: number }>(req: Promise<T>): Promise<T> {
  const r = await req;
  expect(r.status).toBeLessThan(300);
  return r;
}

const get = (s: Sessao, caminho: string) =>
  request(app.getHttpServer()).get(caminho).set('Cookie', s.cookie);

async function criarVinculo(
  empresaClienteId: string,
  cargo = 'Analista',
): Promise<string> {
  const id = randomUUID();
  const pessoaId = randomUUID();
  await tenant.run(A, async (tx) => {
    await tx.pessoa.create({
      data: { id: pessoaId, escritorioId: A, nome: `P ${cargo}` },
    });
    await tx.vinculo.create({
      data: {
        id,
        escritorioId: A,
        pessoaId,
        empresaClienteId,
        cargo,
        area: 'Fiscal',
        dataAdmissao: new Date('2026-01-05T00:00:00Z'),
        criadoPorId: usuarioA,
      },
    });
  });
  return id;
}

async function licenca(
  vinculoId: string,
  inicio: string,
  fim: string,
  situacao = 'REGISTRADA',
  tipo = 'LICENCA',
  especie: string | null = 'MATERNIDADE',
): Promise<string> {
  const dados = {
    vinculoId,
    tipo,
    inicio,
    fim,
    ...(especie === null ? {} : { especie }),
  };
  const pedido = situacao === 'PEDIDA' || situacao === 'RECUSADA';
  const criada = await post(
    sessaoAdmA,
    pedido ? '/ausencias/pedidos' : '/ausencias',
    dados,
  );
  expect(criada.status).toBeLessThan(300);
  const id = (criada.body as { id: string }).id;
  if (situacao === 'RECUSADA') {
    await ok(
      post(sessaoAdmA, `/ausencias/${id}/recusar`, { motivo: 'nao aprovado' }),
    );
  }
  if (situacao === 'CANCELADA') {
    await ok(post(sessaoAdmA, `/ausencias/${id}/cancelar`));
  }
  if (situacao === 'REGISTRADA') {
    await ok(post(sessaoAdmA, `/ausencias/${id}/registrar`));
  }
  return id;
}

async function vinculoComLicenca(
  inicio = '2026-03-01',
  fim = '2026-04-30',
  situacao = 'REGISTRADA',
): Promise<string> {
  const id = await criarVinculo(empresaA);
  await licenca(id, inicio, fim, situacao);
  return id;
}

async function excecoesNoBanco(vinculoId: string) {
  return comoOwner(
    (tx) =>
      tx.$queryRaw<
        { id: string; motivo: string; janelaFim: Date; criadoPorId: string }[]
      >`
        SELECT "id", "motivo", "janelaFim", "criadoPorId" FROM "DesligamentoExcecao" WHERE "vinculoId" = ${vinculoId}`,
    A,
  );
}

async function dataDesligamentoNoBanco(
  vinculoId: string,
): Promise<string | null> {
  const linha = await tenant.run(A, (tx) =>
    tx.vinculo.findFirst({
      where: { id: vinculoId, escritorioId: A },
      select: { dataDesligamento: true },
    }),
  );
  return linha?.dataDesligamento
    ? linha.dataDesligamento.toISOString().slice(0, 10)
    : null;
}

async function cargoNoBanco(vinculoId: string): Promise<string | null> {
  const linha = await tenant.run(A, (tx) =>
    tx.vinculo.findFirst({
      where: { id: vinculoId, escritorioId: A },
      select: { cargo: true },
    }),
  );
  return linha?.cargo ?? null;
}

async function contarAlteracoes(vinculoId: string): Promise<number> {
  return tenant.run(A, (tx) =>
    tx.vinculoAlteracao.count({ where: { escritorioId: A, vinculoId } }),
  );
}

beforeAll(async () => {
  app = await criarApp();
  A = await criarEscritorio(`EA-${sufixo}`);
  B = await criarEscritorio(`EB-${sufixo}`);
  usuarioA = (
    await criarUsuario(A, { nome: 'Adm A', email: emailAdmA, papel: 'ADMIN' })
  ).id;
  await criarUsuario(A, { nome: 'Ana A', email: emailAnaA, papel: 'ANALISTA' });
  const usuarioB = (
    await criarUsuario(B, { nome: 'Adm B', email: emailAdmB, papel: 'ADMIN' })
  ).id;
  await tenant.run(
    A,
    (tx) =>
      modulos.ligar(tx, { escritorioId: A, usuarioId: usuarioA }, 'PESSOAS'),
    { usuarioId: usuarioA },
  );
  await tenant.run(
    A,
    (tx) =>
      modulos.ligar(tx, { escritorioId: A, usuarioId: usuarioA }, 'FERIAS'),
    { usuarioId: usuarioA },
  );
  await tenant.run(
    B,
    (tx) =>
      modulos.ligar(tx, { escritorioId: B, usuarioId: usuarioB }, 'PESSOAS'),
    { usuarioId: usuarioB },
  );
  empresaA = randomUUID();
  await tenant.run(A, (tx) =>
    tx.empresaCliente.create({
      data: { id: empresaA, escritorioId: A, nome: 'EA', cnpj: CNPJ() },
    }),
  );
  sessaoAdmA = await sessaoDe(emailAdmA);
  sessaoAnaA = await sessaoDe(emailAnaA);
  sessaoAdmB = await sessaoDe(emailAdmB);
  JANELA = await vinculoComLicenca();
  FORA = await vinculoComLicenca();
  CANCELADA = await vinculoComLicenca('2026-03-01', '2026-04-30', 'CANCELADA');
  PEDIDA = await vinculoComLicenca('2026-03-01', '2026-04-30', 'PEDIDA');
  OUTRO_TIPO = await criarVinculo(empresaA);
  await licenca(
    OUTRO_TIPO,
    '2026-03-01',
    '2026-04-30',
    'REGISTRADA',
    'ATESTADO',
    null,
  );
  CARGO = await vinculoComLicenca();
  REABRIR = await vinculoComLicenca();
  ATOMICO = await vinculoComLicenca();
  CONC = await vinculoComLicenca();
  SEM_EXCECAO = await criarVinculo(empresaA);
  HOJE = await criarVinculo(empresaA);
  await licenca(HOJE, diaSP(-30), diaSP(-1));
});

afterAll(async () => {
  await app?.close();
  await apagarEscritorios([A, B]);
  await prisma.$disconnect();
});

describe('desligamento dentro da janela de estabilidade', () => {
  it('dentro da janela sem justa causa = 422 com estabilidadeAte e nada gravado', async () => {
    const r = await patch(sessaoAdmA, JANELA, {
      dataDesligamento: '2026-09-15',
    }).expect(422);
    expect(r.body).toMatchObject({
      statusCode: 422,
      message: MSG_ESTABILIDADE,
      estabilidadeAte: '2026-09-30',
    });
    expect(await dataDesligamentoNoBanco(JANELA)).toBeNull();
  });

  it('no ultimo dia da estabilidade = 422', async () => {
    await patch(sessaoAdmA, JANELA, { dataDesligamento: '2026-09-30' }).expect(
      422,
    );
  });

  it('um dia depois do fim da estabilidade = 200 sem excecao', async () => {
    const r = await patch(sessaoAdmA, FORA, {
      dataDesligamento: '2026-10-01',
    }).expect(200);
    expect(r.body).not.toHaveProperty('excecao');
    expect(await dataDesligamentoNoBanco(FORA)).toBe('2026-10-01');
  });

  it('licenca cancelada libera o desligamento', async () => {
    await patch(sessaoAdmA, CANCELADA, {
      dataDesligamento: '2026-09-15',
    }).expect(200);
  });

  it('licenca pedida (pendente) nao bloqueia', async () => {
    await patch(sessaoAdmA, PEDIDA, { dataDesligamento: '2026-09-15' }).expect(
      200,
    );
  });

  it('ausencia de outro tipo (atestado) nao bloqueia', async () => {
    await patch(sessaoAdmA, OUTRO_TIPO, {
      dataDesligamento: '2026-09-15',
    }).expect(200);
  });

  it('estabilidade vigente hoje: desligar agora = 422', async () => {
    const r = await patch(sessaoAdmA, HOJE, {
      dataDesligamento: diaSP(5),
    }).expect(422);
    expect(corpo<CorpoPatch>(r).estabilidadeAte).toBe(somarMeses(diaSP(-1), 5));
    expect(corpo<CorpoPatch>(r).message).toBe(MSG_ESTABILIDADE);
  });
});

describe('bypass por justa causa', () => {
  it('justa causa com motivo grava a excecao, devolve o recibo e audita EXCECAO sem o motivo', async () => {
    const r = await patch(sessaoAdmA, JANELA, {
      dataDesligamento: '2026-09-15',
      justaCausa: true,
      motivoJustaCausa: MOTIVO,
    }).expect(200);
    expect(corpo<CorpoPatch>(r).excecao).toEqual({
      id: expect.any(String) as string,
      tipo: 'ESTABILIDADE_MATERNIDADE',
      janelaFim: '2026-09-30',
    });
    expect(corpo<CorpoPatch>(r).excecao).not.toHaveProperty('motivo');
    const linhas = await excecoesNoBanco(JANELA);
    expect(linhas).toHaveLength(1);
    expect(linhas[0].motivo.startsWith('v1.')).toBe(true);
    expect(linhas[0].motivo).not.toContain(MOTIVO);
    const auditoria = await comoOwner(
      (tx) =>
        tx.auditoria.findMany({
          where: {
            escritorioId: A,
            acao: 'EXCECAO',
            alvo: `Vinculo:${JANELA}`,
          },
        }),
      A,
    );
    expect(auditoria).toHaveLength(1);
    expect(JSON.stringify(auditoria)).not.toContain(MOTIVO);
  });

  it('motivo de 9 caracteres = 422 de motivo e nada gravado', async () => {
    const r = await patch(sessaoAdmA, CONC, {
      dataDesligamento: '2026-09-15',
      justaCausa: true,
      motivoJustaCausa: '123456789',
    }).expect(422);
    expect(corpo<CorpoPatch>(r).message).toBe(MSG_MOTIVO);
    expect(await dataDesligamentoNoBanco(CONC)).toBeNull();
  });

  it('motivo sem justa causa = 400', async () => {
    await patch(sessaoAdmA, SEM_EXCECAO, {
      dataDesligamento: '2026-10-05',
      motivoJustaCausa: MOTIVO_10,
    }).expect(400);
  });

  it('GET excecoes devolve o motivo decifrado para ADMIN e para ANALISTA', async () => {
    const admin = await get(sessaoAdmA, `/vinculos/${JANELA}/excecoes`).expect(
      200,
    );
    expect(corpo<ExcecaoLida[]>(admin)).toHaveLength(1);
    expect(corpo<ExcecaoLida[]>(admin)[0]).toMatchObject({
      tipo: 'ESTABILIDADE_MATERNIDADE',
      motivo: MOTIVO,
      janelaFim: '2026-09-30',
      dataDesligamento: '2026-09-15',
    });
    const analista = await get(
      sessaoAnaA,
      `/vinculos/${JANELA}/excecoes`,
    ).expect(200);
    expect(corpo<ExcecaoLida[]>(analista)[0].motivo).toBe(MOTIVO);
  });

  it('GET estabilidade: janelas do vinculo e emEstabilidade false fora de hoje', async () => {
    const r = await get(sessaoAdmA, `/vinculos/${JANELA}/estabilidade`).expect(
      200,
    );
    expect(r.body).toEqual({
      emEstabilidade: false,
      janelas: [
        {
          inicio: '2026-03-01',
          fim: '2026-04-30',
          estabilidadeAte: '2026-09-30',
        },
      ],
    });
  });

  it('GET estabilidade: emEstabilidade true quando hoje esta na janela', async () => {
    const r = await get(sessaoAdmA, `/vinculos/${HOJE}/estabilidade`).expect(
      200,
    );
    expect(corpo<{ emEstabilidade: boolean }>(r).emEstabilidade).toBe(true);
  });

  it('reabrir (null) passa mesmo com desligamento de justa causa na janela', async () => {
    await patch(sessaoAdmA, REABRIR, {
      dataDesligamento: '2026-09-15',
      justaCausa: true,
      motivoJustaCausa: MOTIVO,
    }).expect(200);
    const r = await patch(sessaoAdmA, REABRIR, {
      dataDesligamento: null,
    }).expect(200);
    expect(corpo<CorpoPatch>(r).dataDesligamento).toBeNull();
    expect(await dataDesligamentoNoBanco(REABRIR)).toBeNull();
  });

  it('dois PATCH paralelos com justa causa: um so grava a excecao, os dois respondem 200', async () => {
    const dados = {
      dataDesligamento: '2026-09-20',
      justaCausa: true,
      motivoJustaCausa: MOTIVO,
    };
    // Outra conexao segura o lock do vinculo: os dois PATCH leem e so depois esperam o lock.
    let liberar!: () => void;
    const segurar = new Promise<void>((r) => (liberar = r));
    let travado!: () => void;
    const sinal = new Promise<void>((r) => (travado = r));
    const segurando = tenant.run(A, async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "Vinculo" WHERE "id" = ${CONC} AND "escritorioId" = ${A} FOR NO KEY UPDATE`;
      travado();
      await segurar;
    });
    await sinal;
    const paralelos = Promise.all([
      patch(sessaoAdmA, CONC, dados),
      patch(sessaoAdmA, CONC, dados),
    ]);
    await new Promise((r) => setTimeout(r, 1500));
    liberar();
    await segurando;
    const [r1, r2] = await paralelos;
    expect([r1.status, r2.status]).toEqual([200, 200]);
    const comExcecao = [r1, r2].filter(
      (r) => corpo<CorpoPatch>(r).excecao !== undefined,
    );
    expect(comExcecao).toHaveLength(1);
    expect(await excecoesNoBanco(CONC)).toHaveLength(1);
  });

  it('atomicidade: falha no INSERT da excecao desfaz o desligamento', async () => {
    await comoOwner(async (tx) => {
      await tx.$executeRawUnsafe(
        `CREATE OR REPLACE FUNCTION falha_injetada_teste() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'FALHA_INJETADA'; END $$`,
      );
      await tx.$executeRawUnsafe(
        'CREATE TRIGGER falha_injetada_teste BEFORE INSERT ON "DesligamentoExcecao" FOR EACH ROW EXECUTE FUNCTION falha_injetada_teste()',
      );
    });
    try {
      const r = await patch(sessaoAdmA, ATOMICO, {
        dataDesligamento: '2026-09-15',
        justaCausa: true,
        motivoJustaCausa: MOTIVO,
      });
      expect(r.status).toBeGreaterThanOrEqual(500);
    } finally {
      await comoOwner(async (tx) => {
        await tx.$executeRawUnsafe(
          'DROP TRIGGER IF EXISTS falha_injetada_teste ON "DesligamentoExcecao"',
        );
        await tx.$executeRawUnsafe(
          'DROP FUNCTION IF EXISTS falha_injetada_teste()',
        );
      });
    }
    expect(await dataDesligamentoNoBanco(ATOMICO)).toBeNull();
    expect(await excecoesNoBanco(ATOMICO)).toHaveLength(0);
  });

  it('atomicidade: falha na auditoria EXCECAO desfaz a excecao e o desligamento', async () => {
    await comoOwner(async (tx) => {
      await tx.$executeRawUnsafe(
        `CREATE OR REPLACE FUNCTION falha_auditoria_excecao_teste() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW."acao" = 'EXCECAO' THEN RAISE EXCEPTION 'FALHA_INJETADA'; END IF; RETURN NEW; END $$`,
      );
      await tx.$executeRawUnsafe(
        'CREATE TRIGGER falha_auditoria_excecao_teste BEFORE INSERT ON "Auditoria" FOR EACH ROW EXECUTE FUNCTION falha_auditoria_excecao_teste()',
      );
    });
    const vinculoAlvo = await vinculoComLicenca();
    try {
      const r = await patch(sessaoAdmA, vinculoAlvo, {
        dataDesligamento: '2026-09-15',
        justaCausa: true,
        motivoJustaCausa: MOTIVO,
      });
      expect(r.status).toBeGreaterThanOrEqual(500);
    } finally {
      await comoOwner(async (tx) => {
        await tx.$executeRawUnsafe(
          'DROP TRIGGER IF EXISTS falha_auditoria_excecao_teste ON "Auditoria"',
        );
        await tx.$executeRawUnsafe(
          'DROP FUNCTION IF EXISTS falha_auditoria_excecao_teste()',
        );
      });
    }
    expect(await dataDesligamentoNoBanco(vinculoAlvo)).toBeNull();
    expect(await excecoesNoBanco(vinculoAlvo)).toHaveLength(0);
  });

  it('desligar dentro da janela junto com cargo: 422 e nada gravado (nem evento de cargo)', async () => {
    const antes = await contarAlteracoes(CARGO);
    await patch(sessaoAdmA, CARGO, {
      cargo: 'Gerente',
      vigenteDesde: '2026-04-01',
      dataDesligamento: '2026-09-15',
    }).expect(422);
    expect(await cargoNoBanco(CARGO)).toBe('Analista');
    expect(await contarAlteracoes(CARGO)).toBe(antes);
    expect(await dataDesligamentoNoBanco(CARGO)).toBeNull();
  });
});

describe('isolamento e permissoes', () => {
  it('escritorio B: PATCH, estabilidade e excecoes de vinculo de A = 404', async () => {
    await patch(sessaoAdmB, JANELA, { dataDesligamento: '2026-10-05' }).expect(
      404,
    );
    await get(sessaoAdmB, `/vinculos/${JANELA}/estabilidade`).expect(404);
    await get(sessaoAdmB, `/vinculos/${JANELA}/excecoes`).expect(404);
  });

  it('RLS: papel app nao enxerga excecao de outro escritorio', async () => {
    const linhas = await tenant.run(B, (tx) =>
      tx.desligamentoExcecao.findMany({ where: { vinculoId: JANELA } }),
    );
    expect(linhas).toEqual([]);
  });

  it('RLS: papel app nao insere excecao com escritorio de outro contexto', async () => {
    await expect(
      tenant.run(B, (tx) =>
        tx.desligamentoExcecao.create({
          data: {
            id: randomUUID(),
            escritorioId: A,
            vinculoId: JANELA,
            tipo: 'ESTABILIDADE_MATERNIDADE',
            motivo: 'v1.k1.x.y.z',
            dataDesligamento: new Date('2026-09-15T00:00:00Z'),
            janelaFim: new Date('2026-09-30T00:00:00Z'),
            criadoPorId: usuarioA,
          },
        }),
      ),
    ).rejects.toThrow();
  });

  it('UPDATE e DELETE diretos do papel app sao negados', async () => {
    const id = (await excecoesNoBanco(JANELA))[0].id;
    await expect(
      tenant.run(
        A,
        (tx) =>
          tx.$executeRaw`UPDATE "DesligamentoExcecao" SET "tipo" = "tipo" WHERE "id" = ${id}`,
      ),
    ).rejects.toThrow(/permission denied/);
    await expect(
      tenant.run(
        A,
        (tx) =>
          tx.$executeRaw`DELETE FROM "DesligamentoExcecao" WHERE "id" = ${id}`,
      ),
    ).rejects.toThrow(/permission denied/);
  });

  it('grants: papel app so SELECT e INSERT', async () => {
    const priv = async (p: string) => {
      const [linha] = await prisma.$queryRaw<{ ok: boolean }[]>`
        SELECT has_table_privilege(${PAPEL_APP}, '"DesligamentoExcecao"', ${p}) AS ok`;
      return linha.ok;
    };
    expect(await priv('SELECT')).toBe(true);
    expect(await priv('INSERT')).toBe(true);
    expect(await priv('UPDATE')).toBe(false);
    expect(await priv('DELETE')).toBe(false);
  });
});

// Item 9, rodada 2: especie cifrada de verdade, motivo ilegivel e LEU em /excecoes.
describe('especie cifrada e leitura de excecoes (rodada 2)', () => {
  it('especie da licenca no banco nao e texto puro (le como owner)', async () => {
    const v = await vinculoComLicenca('2026-03-01', '2026-04-30', 'PREVISTA');
    const linhas = await comoOwner(
      (tx) =>
        tx.$queryRaw<{ especie: string }[]>`
          SELECT "especie" FROM "Ausencia" WHERE "vinculoId" = ${v} AND "tipo" = 'LICENCA'`,
      A,
    );
    expect(linhas).toHaveLength(1);
    expect(linhas[0].especie).not.toBe('MATERNIDADE');
    expect(linhas[0].especie).toMatch(/^v1\./);
  });

  it('licenca PREVISTA criada pela API aciona a estabilidade (422)', async () => {
    const v = await vinculoComLicenca('2026-03-01', '2026-04-30', 'PREVISTA');
    const r = await patch(sessaoAdmA, v, { dataDesligamento: '2026-09-30' });
    expect(r.status).toBe(422);
    expect(r.body).toMatchObject({
      message: MSG_ESTABILIDADE,
      estabilidadeAte: '2026-09-30',
    });
  });

  it('licenca RECUSADA nao aciona (pedido recusado pela API)', async () => {
    const v = await vinculoComLicenca('2026-03-01', '2026-04-30', 'RECUSADA');
    await patch(sessaoAdmA, v, { dataDesligamento: '2026-09-30' }).expect(200);
  });

  it('licenca de outra especie (AUXILIO_DOENCA) nao aciona', async () => {
    const v = await criarVinculo(empresaA);
    await licenca(
      v,
      '2026-03-01',
      '2026-04-30',
      'REGISTRADA',
      'LICENCA',
      'AUXILIO_DOENCA',
    );
    await patch(sessaoAdmA, v, { dataDesligamento: '2026-09-30' }).expect(200);
  });

  it('GET excecoes com motivo ilegivel (ciphertext corrompido): 200, motivo null, ilegivel true', async () => {
    const v = await vinculoComLicenca();
    await patch(sessaoAdmA, v, {
      dataDesligamento: '2026-09-30',
      justaCausa: true,
      motivoJustaCausa: MOTIVO,
    }).expect(200);
    await comoOwner(
      (tx) =>
        tx.$executeRaw`
          UPDATE "DesligamentoExcecao" SET "motivo" = 'v1.k1.AAAA.BBBB.CCCC' WHERE "vinculoId" = ${v}`,
      A,
    );
    const r = await get(sessaoAdmA, `/vinculos/${v}/excecoes`).expect(200);
    const lista = r.body as { motivo: string | null; ilegivel: boolean }[];
    expect(lista).toHaveLength(1);
    expect(lista[0]).toMatchObject({ motivo: null, ilegivel: true });
  });

  it('especie corrompida: PATCH de desligamento = 500 e nada e gravado', async () => {
    const v = await vinculoComLicenca('2026-03-01', '2026-04-30', 'REGISTRADA');
    await comoOwner(
      (tx) =>
        tx.$executeRaw`
          UPDATE "Ausencia" SET "especie" = 'v1.k1.AAAA.BBBB.CCCC'
          WHERE "vinculoId" = ${v} AND "tipo" = 'LICENCA'`,
      A,
    );
    const r = await patch(sessaoAdmA, v, { dataDesligamento: '2026-09-30' });
    expect(r.status).toBe(500);
    const vinculo = await comoOwner(
      (tx) =>
        tx.$queryRaw<{ dataDesligamento: Date | null }[]>`
          SELECT "dataDesligamento" FROM "Vinculo" WHERE "id" = ${v}`,
      A,
    );
    expect(vinculo[0].dataDesligamento).toBeNull();
    expect(await excecoesNoBanco(v)).toHaveLength(0);
    const eventos = await comoOwner(
      (tx) =>
        tx.$queryRaw<{ n: number }[]>`
          SELECT count(*)::int AS n FROM "VinculoAlteracao" WHERE "vinculoId" = ${v}`,
      A,
    );
    expect(eventos[0].n).toBe(0);
    const alterou = await comoOwner(
      (tx) =>
        tx.$queryRaw<{ n: number }[]>`
          SELECT count(*)::int AS n FROM "Auditoria"
          WHERE "escritorioId" = ${A} AND "acao" = 'ALTEROU' AND "alvo" = ${`Vinculo:${v}`}`,
      A,
    );
    expect(alterou[0].n).toBe(0);
  });

  it('GET excecoes com motivo legivel audita LEU no Vinculo, sem o texto do motivo', async () => {
    const v = await vinculoComLicenca();
    await patch(sessaoAdmA, v, {
      dataDesligamento: '2026-09-30',
      justaCausa: true,
      motivoJustaCausa: MOTIVO,
    }).expect(200);
    await get(sessaoAdmA, `/vinculos/${v}/excecoes`).expect(200);
    const trilha = await comoOwner(
      (tx) =>
        tx.$queryRaw<{ acao: string; alvo: string }[]>`
          SELECT "acao", "alvo" FROM "Auditoria"
          WHERE "escritorioId" = ${A} AND "acao" = 'LEU' AND "alvo" = ${`Vinculo:${v}`}`,
      A,
    );
    expect(trilha).toHaveLength(1);
    expect(JSON.stringify(trilha)).not.toContain(MOTIVO);
  });
});
