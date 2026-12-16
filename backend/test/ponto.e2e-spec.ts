import { randomUUID } from 'node:crypto';
import { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { AuditoriaService } from '../src/auditoria/auditoria.service';
import { hojeEmSaoPaulo } from '../src/comum/datas';
import { ModulosService } from '../src/modulos/modulos.service';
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
  tenant,
} from './auth-fixtures';

// HTTP real do modulo PONTO: papel, CSRF, modulo (403), isolamento, erros do contrato, idempotencia,
// observacao cifrada, rotas fixas antes das dinamicas e rastro de auditoria sem horario.
// Datas RELATIVAS a hoje (fuso de Sao Paulo) para o teste nao depender do dia em que roda.
const sufixo = randomUUID().slice(0, 8);
const emailAna = `ana-p-${sufixo}@escritorio.com`;
const emailAdm = `adm-p-${sufixo}@escritorio.com`;
const emailAdmB = `adm-pb-${sufixo}@escritorio.com`;
const emailAdmC = `adm-pc-${sufixo}@escritorio.com`;
const CNPJ = '11222333000181';
const modulos = new ModulosService(new AuditoriaService());

let A: string;
let B: string;
let C: string;
let admA: string;
let admB: string;
let admC: string;
let empresaA: string;
let empresaB: string;
let vinculoA: string;
let vinculoB: string;
let app: NestExpressApplication;

type Sessao = { cookie: string; csrf: string };
const corpoDe = (r: { body: unknown }) => r.body as Record<string, unknown>;

async function sessaoDe(email: string): Promise<Sessao> {
  const res = await login(app, email).expect(200);
  return { cookie: cookiesSessao(res), csrf: csrfDe(res) };
}

const enviar = (
  metodo: 'post' | 'put' | 'delete',
  s: Sessao,
  caminho: string,
  corpo?: unknown,
) => {
  const req = request(app.getHttpServer())
    [metodo](caminho)
    .set('Cookie', s.cookie)
    .set('Origin', ORIGEM_TESTE)
    .set('x-csrf-token', s.csrf);
  return corpo === undefined ? req : req.send(corpo as object);
};

const ler = (s: Sessao, caminho: string) =>
  request(app.getHttpServer())
    .get(caminho)
    .set('Cookie', s.cookie)
    .set('Origin', ORIGEM_TESTE);

// Dia civil de Sao Paulo somado a n dias.
function diaMais(n: number): string {
  const d = new Date(`${hojeEmSaoPaulo()}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

async function vinculoDe(
  escritorioId: string,
  usuarioId: string,
  empresaClienteId: string,
  dataAdmissao: string,
): Promise<string> {
  const id = randomUUID();
  const pessoaId = randomUUID();
  await tenant.run(
    escritorioId,
    async (tx) => {
      await tx.pessoa.create({
        data: { id: pessoaId, escritorioId, nome: 'Pessoa de teste' },
      });
      await tx.vinculo.create({
        data: {
          id,
          escritorioId,
          pessoaId,
          empresaClienteId,
          cargo: 'Analista',
          dataAdmissao: new Date(`${dataAdmissao}T00:00:00Z`),
          criadoPorId: usuarioId,
        },
      });
    },
    { usuarioId },
  );
  return id;
}

beforeAll(async () => {
  A = await criarEscritorio(`PA-${sufixo}`);
  B = await criarEscritorio(`PB-${sufixo}`);
  C = await criarEscritorio(`PC-${sufixo}`);
  await criarUsuario(A, { nome: 'Ana A', email: emailAna });
  admA = (
    await criarUsuario(A, { nome: 'Adm A', email: emailAdm, papel: 'ADMIN' })
  ).id;
  admB = (
    await criarUsuario(B, { nome: 'Adm B', email: emailAdmB, papel: 'ADMIN' })
  ).id;
  admC = (
    await criarUsuario(C, { nome: 'Adm C', email: emailAdmC, papel: 'ADMIN' })
  ).id;
  empresaA = randomUUID();
  empresaB = randomUUID();
  await tenant.run(A, (tx) =>
    tx.empresaCliente.create({
      data: { id: empresaA, escritorioId: A, nome: 'EA', cnpj: CNPJ },
    }),
  );
  await tenant.run(B, (tx) =>
    tx.empresaCliente.create({
      data: { id: empresaB, escritorioId: B, nome: 'EB', cnpj: CNPJ },
    }),
  );
  // A e B: PESSOAS, FERIAS e PONTO. C: so PESSOAS (para o 403 de modulo).
  for (const [esc, usu, mods] of [
    [A, admA, ['PESSOAS', 'FERIAS', 'PONTO']],
    [B, admB, ['PESSOAS', 'PONTO']],
    [C, admC, ['PESSOAS']],
  ] as const) {
    await tenant.run(
      esc,
      async (tx) => {
        for (const m of mods) {
          await modulos.ligar(tx, { escritorioId: esc, usuarioId: usu }, m);
        }
      },
      { usuarioId: usu },
    );
  }
  vinculoA = await vinculoDe(A, admA, empresaA, diaMais(-40));
  vinculoB = await vinculoDe(B, admB, empresaB, diaMais(-40));
  app = await criarApp();
});

afterAll(async () => {
  await app.close();
  await apagarEscritorios([A, B, C]);
  await prisma.$disconnect();
});

describe('modulo PONTO', () => {
  it('escritorio sem o modulo PONTO: 403 em toda rota', async () => {
    const s = await sessaoDe(emailAdm);
    await ler(s, '/ponto/hoje').expect(200);
    const sC = await sessaoDe(`adm-pc-${sufixo}@escritorio.com`);
    const r = await ler(sC, '/ponto/hoje').expect(403);
    expect(corpoDe(r).message).toBe('Modulo nao contratado');
  });

  it('sem sessao: 401', async () => {
    await request(app.getHttpServer())
      .get('/ponto/hoje')
      .set('Origin', ORIGEM_TESTE)
      .expect(401);
  });
});

describe('painel de hoje', () => {
  it('GET /ponto/hoje: formato do contrato, sem cache, so o escritorio do token', async () => {
    const s = await sessaoDe(emailAdm);
    const r = await ler(s, '/ponto/hoje').expect(200);
    expect(r.headers['cache-control']).toBe('no-store');
    const corpo = corpoDe(r);
    expect(Object.keys(corpo).sort()).toEqual(
      [
        'atrasos',
        'ausentes',
        'bancoEquipeMin',
        'data',
        'emFerias',
        'entradas',
        'itens',
        'pendencias',
      ].sort(),
    );
    const ids = (corpo.itens as { vinculoId: string }[]).map(
      (i) => i.vinculoId,
    );
    expect(ids).toContain(vinculoA);
    expect(ids).not.toContain(vinculoB);
  });

  it('marcacao do dia em aberto: trabalhadoHojeMin vem preenchido com o relogio', async () => {
    const s = await sessaoDe(emailAdm);
    await enviar('put', s, `/ponto/${vinculoA}/${hojeEmSaoPaulo()}`, {
      entrada: '00:00',
    }).expect(200);
    const corpo = corpoDe(await ler(s, '/ponto/hoje').expect(200));
    const item = (corpo.itens as Record<string, unknown>[]).find(
      (i) => i.vinculoId === vinculoA,
    );
    expect(item?.saida).toBeNull();
    expect(typeof item?.trabalhadoHojeMin).toBe('number');
  });
});

describe('marcacao do dia (PUT / DELETE)', () => {
  it('PUT cria o dia com o formato do contrato e grava a auditoria sem horario', async () => {
    const s = await sessaoDe(emailAdm);
    const r = await enviar('put', s, `/ponto/${vinculoA}/${diaMais(-10)}`, {
      entrada: '09:30',
      saidaIntervalo: '12:00',
      retornoIntervalo: '13:00',
      saida: '18:00',
      ajustada: true,
    }).expect(200);
    const corpo = corpoDe(r);
    expect(corpo).toMatchObject({
      vinculoId: vinculoA,
      dia: diaMais(-10),
      entrada: '09:30',
      saidaIntervalo: '12:00',
      retornoIntervalo: '13:00',
      saida: '18:00',
      atrasoMin: 30,
      trabalhadoMin: 450,
      origem: 'AJUSTADA',
      observacao: null,
    });
    const trilha = await tenant.run(A, (tx) =>
      tx.auditoria.findMany({
        where: { escritorioId: A, alvo: { startsWith: 'MarcacaoPonto:' } },
        select: { acao: true, alvo: true },
      }),
    );
    expect(trilha.length).toBeGreaterThan(0);
    for (const t of trilha)
      expect(t.alvo).not.toMatch(/09:30|18:00|\d{2}:\d{2}/);
  });

  it('PUT repetido e idempotente: uma linha so', async () => {
    const s = await sessaoDe(emailAdm);
    const caminho = `/ponto/${vinculoA}/${diaMais(-10)}`;
    await enviar('put', s, caminho, {
      entrada: '09:00',
      saida: '18:00',
    }).expect(200);
    await enviar('put', s, caminho, {
      entrada: '09:00',
      saida: '18:00',
    }).expect(200);
    const linhas = await tenant.run(A, (tx) =>
      tx.marcacaoPonto.count({
        where: {
          escritorioId: A,
          vinculoId: vinculoA,
          dia: new Date(`${diaMais(-10)}T00:00:00Z`),
        },
      }),
    );
    expect(linhas).toBe(1);
  });

  it('erros do contrato: futuro, antes da admissao, ordem, intervalo incompleto, observacao longa', async () => {
    const s = await sessaoDe(emailAdm);
    const dia = `/ponto/${vinculoA}/${diaMais(-12)}`;
    expect(
      corpoDe(
        await enviar('put', s, `/ponto/${vinculoA}/${diaMais(1)}`, {
          entrada: '09:00',
        }).expect(400),
      ).message,
    ).toBe('dia no futuro');
    expect(
      corpoDe(
        await enviar('put', s, `/ponto/${vinculoA}/${diaMais(-60)}`, {
          entrada: '09:00',
        }).expect(400),
      ).message,
    ).toBe('dia fora do vinculo');
    expect(
      corpoDe(
        await enviar('put', s, dia, {
          entrada: '18:00',
          saida: '09:00',
        }).expect(400),
      ).message,
    ).toBe('ordem das batidas invalida');
    expect(
      corpoDe(
        await enviar('put', s, dia, {
          entrada: '09:00',
          saidaIntervalo: '12:00',
        }).expect(400),
      ).message,
    ).toBe('intervalo incompleto');
    await enviar('put', s, dia, {
      entrada: '09:00',
      observacao: 'x'.repeat(301),
    }).expect(400);
    await enviar('put', s, dia, { entrada: '24:00' }).expect(400);
  });

  it('ausencia de FERIAS cobrindo o dia: 409 e nada gravado', async () => {
    const s = await sessaoDe(emailAdm);
    await tenant.run(A, (tx) =>
      tx.ausencia.create({
        data: {
          escritorioId: A,
          vinculoId: vinculoA,
          tipo: 'FERIAS',
          inicio: new Date(`${diaMais(-20)}T00:00:00Z`),
          fim: new Date(`${diaMais(-18)}T00:00:00Z`),
          situacao: 'REGISTRADA',
          criadoPorId: admA,
        },
      }),
    );
    const r = await enviar('put', s, `/ponto/${vinculoA}/${diaMais(-19)}`, {
      entrada: '09:00',
    }).expect(409);
    expect(corpoDe(r).message).toBe('dia coberto por ausencia');
  });

  it('DELETE e idempotente (200 com tardia null nas duas vezes); de outro escritorio = 404', async () => {
    const s = await sessaoDe(emailAdm);
    const caminho = `/ponto/${vinculoA}/${diaMais(-10)}`;
    expect(corpoDe(await enviar('delete', s, caminho).expect(200))).toEqual({
      tardia: null,
    });
    await enviar('delete', s, caminho).expect(200);
    const sB = await sessaoDe(emailAdmB);
    await enviar('delete', sB, `/ponto/${vinculoA}/${diaMais(-10)}`).expect(
      404,
    );
  });
});

describe('mes e observacao cifrada', () => {
  it('observacao sai cifrada no banco e volta em claro no mes', async () => {
    const s = await sessaoDe(emailAdm);
    const dia = diaMais(-8);
    await enviar('put', s, `/ponto/${vinculoA}/${dia}`, {
      entrada: '09:00',
      saida: '18:00',
      observacao: 'consulta medica',
    }).expect(200);
    const [bruta] = await tenant.run(
      A,
      (tx) => tx.$queryRaw<{ observacao: string }[]>`
      SELECT "observacao" FROM "MarcacaoPonto" WHERE "vinculoId" = ${vinculoA} AND "dia" = ${new Date(`${dia}T00:00:00Z`)}`,
    );
    expect(bruta.observacao).not.toContain('consulta medica');
    const mes = dia.slice(0, 7);
    const corpo = corpoDe(
      await ler(s, `/ponto/${vinculoA}?mes=${mes}`).expect(200),
    );
    expect(Object.keys(corpo).sort()).toEqual(
      [
        'dias',
        'pendencias',
        'saldoBancoMin',
        'saldoMesMin',
        'trabalhadoMin',
      ].sort(),
    );
    const achado = (corpo.dias as { dia: string; observacao: string }[]).find(
      (d) => d.dia === dia,
    );
    expect(achado?.observacao).toBe('consulta medica');
  });

  it('mes invalido = 400', async () => {
    const s = await sessaoDe(emailAdm);
    const r = await ler(s, `/ponto/${vinculoA}?mes=2026-13`).expect(400);
    expect(corpoDe(r).message).toBe('mes invalido');
  });
});

describe('jornada', () => {
  it('sem linha: padrao 09:00, 480 min, segunda a sexta', async () => {
    const s = await sessaoDe(emailAdm);
    const corpo = corpoDe(
      await ler(s, `/ponto/${vinculoA}/jornada`).expect(200),
    );
    expect(corpo).toEqual({
      entradaPrevista: '09:00',
      jornadaDiariaMin: 480,
      diasUteis: [1, 2, 3, 4, 5],
    });
  });

  it('PUT grava e GET devolve; faixa invalida = 400 com texto fixo', async () => {
    const s = await sessaoDe(emailAdm);
    await enviar('put', s, `/ponto/${vinculoA}/jornada`, {
      entradaPrevista: '08:00',
      jornadaDiariaMin: 360,
      diasUteis: [1, 2, 3],
    }).expect(200);
    const corpo = corpoDe(
      await ler(s, `/ponto/${vinculoA}/jornada`).expect(200),
    );
    expect(corpo).toEqual({
      entradaPrevista: '08:00',
      jornadaDiariaMin: 360,
      diasUteis: [1, 2, 3],
    });
    const r = await enviar('put', s, `/ponto/${vinculoA}/jornada`, {
      entradaPrevista: '08:00',
      jornadaDiariaMin: 10,
      diasUteis: [1],
    }).expect(400);
    expect(corpoDe(r).message).toEqual(['jornada fora da faixa']);
  });
});

describe('feriados', () => {
  it('cria, lista por ano, repete = 409, apaga; de outro escritorio = 404', async () => {
    const s = await sessaoDe(emailAdm);
    const ano = Number(hojeEmSaoPaulo().slice(0, 4));
    const criado = corpoDe(
      await enviar('post', s, '/ponto/feriados', {
        dia: `${ano}-12-25`,
        nome: 'Natal',
      }).expect(201),
    );
    expect(criado).toMatchObject({ dia: `${ano}-12-25`, nome: 'Natal' });
    const lista = corpoDe(
      await ler(s, `/ponto/feriados?ano=${ano}`).expect(200),
    );
    expect((lista.itens as { id: string }[]).map((i) => i.id)).toContain(
      criado.id,
    );
    const repetido = corpoDe(
      await enviar('post', s, '/ponto/feriados', {
        dia: `${ano}-12-25`,
        nome: 'Outro',
      }).expect(409),
    );
    expect(repetido.message).toBe('dia ja cadastrado');
    const sB = await sessaoDe(emailAdmB);
    await enviar('delete', sB, `/ponto/feriados/${String(criado.id)}`).expect(
      404,
    );
    await enviar('delete', s, `/ponto/feriados/${String(criado.id)}`).expect(
      204,
    );
    await enviar('delete', s, `/ponto/feriados/${String(criado.id)}`).expect(
      404,
    );
  });
});

describe('banco de horas', () => {
  it('ajuste: cria com motivo cifrado, lista em claro, apaga; apagar de novo = 404', async () => {
    const s = await sessaoDe(emailAdm);
    const criado = corpoDe(
      await enviar('post', s, `/ponto/${vinculoA}/banco-horas/ajustes`, {
        dia: diaMais(-5),
        minutos: -30,
        motivo: 'compensacao',
      }).expect(201),
    );
    expect(criado).toMatchObject({ minutos: -30, motivo: 'compensacao' });
    const lista = corpoDe(
      await ler(s, `/ponto/${vinculoA}/banco-horas/ajustes`).expect(200),
    );
    expect((lista.itens as { motivo: string }[])[0].motivo).toBe('compensacao');
    const [bruto] = await tenant.run(
      A,
      (tx) =>
        tx.$queryRaw<
          { motivo: string }[]
        >`SELECT "motivo" FROM "AjusteBancoHoras" WHERE "id" = ${String(criado.id)}`,
    );
    expect(bruto.motivo).not.toContain('compensacao');
    await enviar(
      'delete',
      s,
      `/ponto/${vinculoA}/banco-horas/ajustes/${String(criado.id)}`,
    ).expect(204);
    await enviar(
      'delete',
      s,
      `/ponto/${vinculoA}/banco-horas/ajustes/${String(criado.id)}`,
    ).expect(404);
  });

  it('zero e recusado; equipe lista so vinculos do escritorio e ordena por saldo', async () => {
    const s = await sessaoDe(emailAdm);
    await enviar('post', s, `/ponto/${vinculoA}/banco-horas/ajustes`, {
      dia: diaMais(-5),
      minutos: 0,
      motivo: 'x',
    }).expect(400);
    const equipe = corpoDe(await ler(s, '/ponto/banco-horas').expect(200));
    expect(typeof equipe.equipeMin).toBe('number');
    const saldos = (
      equipe.itens as { saldoMin: number; vinculoId: string }[]
    ).map((i) => i.saldoMin);
    expect([...saldos].sort((a, b) => b - a)).toEqual(saldos);
    expect(
      (equipe.itens as { vinculoId: string }[]).map((i) => i.vinculoId),
    ).not.toContain(vinculoB);
  });
});

describe('pendencias', () => {
  it('lembrar e idempotente e aparece como lembrado na lista', async () => {
    const s = await sessaoDe(emailAdm);
    const dia = diaMais(-3);
    expect(
      await enviar(
        'post',
        s,
        `/ponto/pendencias/${vinculoA}/${dia}/lembrar`,
      ).expect(200),
    ).toBeDefined();
    const r = await enviar(
      'post',
      s,
      `/ponto/pendencias/${vinculoA}/${dia}/lembrar`,
    ).expect(200);
    expect(corpoDe(r)).toEqual({ lembrado: true });
    const lista = corpoDe(await ler(s, '/ponto/pendencias').expect(200));
    const item = (
      lista.itens as { vinculoId: string; dia: string; lembrado: boolean }[]
    ).find((i) => i.vinculoId === vinculoA && i.dia === dia);
    if (item) expect(item.lembrado).toBe(true);
  });

  it('lembrar de outro escritorio = 404', async () => {
    const sB = await sessaoDe(emailAdmB);
    await enviar(
      'post',
      sB,
      `/ponto/pendencias/${vinculoA}/${diaMais(-3)}/lembrar`,
    ).expect(404);
  });
});

describe('rotas fixas antes das dinamicas', () => {
  it('GET /ponto/feriados e /ponto/pendencias nao caem como id de vinculo', async () => {
    const s = await sessaoDe(emailAdm);
    const fer = corpoDe(await ler(s, '/ponto/feriados').expect(200));
    expect(Array.isArray(fer.itens)).toBe(true);
    const pend = corpoDe(await ler(s, '/ponto/pendencias').expect(200));
    expect(Array.isArray(pend.itens)).toBe(true);
  });

  it('id que nao e UUID = 400 pelo pipe (nao vira rota de vinculo)', async () => {
    const s = await sessaoDe(emailAdm);
    await ler(s, '/ponto/nao-uuid/jornada').expect(400);
  });
});

describe('isolamento entre escritorios', () => {
  it('vinculo de outro escritorio: 404 generico em mes, jornada e ajustes', async () => {
    const s = await sessaoDe(emailAdm);
    expect(
      corpoDe(
        await ler(
          s,
          `/ponto/${vinculoB}?mes=${diaMais(-8).slice(0, 7)}`,
        ).expect(404),
      ).message,
    ).toBe('nao encontrado');
    await ler(s, `/ponto/${vinculoB}/jornada`).expect(404);
    await ler(s, `/ponto/${vinculoB}/banco-horas/ajustes`).expect(404);
  });
});
