import { randomUUID } from 'node:crypto';
import { Test } from '@nestjs/testing';
import { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { AuditoriaService } from '../src/auditoria/auditoria.service';
import { ModulosService } from '../src/modulos/modulos.service';
import { apagarEscritorios } from './acesso-owner';
import {
  criarEscritorio,
  criarUsuario,
  cookiesSessao,
  csrfDe,
  login,
  ORIGEM_TESTE,
  prisma,
  tenant,
} from './auth-fixtures';
import { RELOGIO } from '../src/ponto/relogio';
import { configurarApp, OPCOES_APP } from '../src/configurar-app';

// Registro por excecao (CLT art. 74 par. 4o, caminho C): config por empresa com teto de 20 ativos
// (gate ao ativar e em toda leitura), presuncao de jornada nos dias uteis sem ocorrencia, e o
// espelho de dias no lugar do relogio. Relogio fixo em 2026-12-15 (terca, meio do mes) para o
// plantio cair na janela de leitura em qualquer dia em que a suite roda.
const HOJE_FIXO = new Date('2026-12-15T12:00:00Z');

const sufixo = randomUUID().slice(0, 8);
const emailAdmW = `adm-xw-${sufixo}@escritorio.com`;
const emailAnW = `ana-xw-${sufixo}@escritorio.com`;
const emailAdmY = `adm-xy-${sufixo}@escritorio.com`;
const emailAdmX = `adm-xx-${sufixo}@escritorio.com`;
const modulos = new ModulosService(new AuditoriaService());

let W: string; // empresa pequena (3 -> 21 vinculos): caminho feliz + gate por dentro
let Y: string; // empresa grande (22 ativos): gate ao ativar
let X: string; // escritorio alheio: isolamento
let admW: string;
let app: NestExpressApplication;

type Sessao = { cookie: string; csrf: string };
const corpoDe = (r: { body: unknown }) => r.body as Record<string, unknown>;

async function sessaoDe(email: string): Promise<Sessao> {
  const res = await login(app, email).expect(200);
  return { cookie: cookiesSessao(res), csrf: csrfDe(res) };
}

const enviar = (
  metodo: 'post' | 'put',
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

async function vinculoDe(
  escritorioId: string,
  usuarioId: string,
  empresaClienteId: string,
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
          dataAdmissao: new Date('2026-10-01T00:00:00Z'),
          criadoPorId: usuarioId,
        },
      });
    },
    { usuarioId },
  );
  return id;
}

const Declaracao =
  'Convencao coletiva da categoria autoriza registro por excecao (CLT art. 74, par. 4o)';

async function configurarW(token: 'ON' | 'OFF' | undefined) {
  const s = await sessaoDe(emailAdmW);
  return enviar(
    'put',
    s,
    `/ponto/excecao/${empresaW}`,
    token === 'ON' ? { ativo: true, declaracao: Declaracao } : { ativo: false },
  );
}

let empresaW: string;
let empresaY: string;
let empresaX: string;
let wa: string;
let wb: string;
let wc: string;

beforeAll(async () => {
  W = await criarEscritorio(`XW-${sufixo}`);
  Y = await criarEscritorio(`XY-${sufixo}`);
  X = await criarEscritorio(`XX-${sufixo}`);
  await criarUsuario(W, { nome: 'Ana W', email: emailAnW });
  admW = (
    await criarUsuario(W, { nome: 'Adm W', email: emailAdmW, papel: 'ADMIN' })
  ).id;
  const admY = (
    await criarUsuario(Y, { nome: 'Adm Y', email: emailAdmY, papel: 'ADMIN' })
  ).id;
  const admX = (
    await criarUsuario(X, { nome: 'Adm X', email: emailAdmX, papel: 'ADMIN' })
  ).id;
  empresaW = randomUUID();
  empresaY = randomUUID();
  empresaX = randomUUID();
  for (const [esc, emp, nome] of [
    [W, empresaW, 'EW'],
    [Y, empresaY, 'EY'],
    [X, empresaX, 'EX'],
  ] as const) {
    await tenant.run(esc, (tx) =>
      tx.empresaCliente.create({
        data: {
          id: emp,
          escritorioId: esc,
          nome,
          cnpj: `9${sufixo.replace(/\D/g, '').padStart(13, '0')}`.slice(0, 14),
        },
      }),
    );
  }
  for (const [esc, usu, mods] of [
    [W, admW, ['PESSOAS', 'FERIAS', 'PONTO', 'DP']],
    [Y, admY, ['PESSOAS', 'PONTO']],
    [X, admX, ['PESSOAS', 'PONTO']],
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
  wa = await vinculoDe(W, admW, empresaW);
  wb = await vinculoDe(W, admW, empresaW);
  wc = await vinculoDe(W, admW, empresaW);
  for (let i = 0; i < 22; i++) await vinculoDe(Y, admY, empresaY);
  await vinculoDe(X, admX, empresaX);

  const mod = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(RELOGIO)
    .useValue(() => HOJE_FIXO)
    .compile();
  app = mod.createNestApplication<NestExpressApplication>(OPCOES_APP);
  configurarApp(app);
  await app.init();
});

afterAll(async () => {
  await app?.close();
  await apagarEscritorios([W, Y, X]);
  await prisma.$disconnect();
});

describe('config do registro por excecao', () => {
  it('padrao: desligado e nao vigente', async () => {
    const s = await sessaoDe(emailAdmW);
    const r = corpoDe(await ler(s, `/ponto/excecao/${empresaW}`).expect(200));
    expect(r.ativo).toBe(false);
    expect(r.vigente).toBe(false);
    expect(r.limite).toBe(20);
  });

  it('ANALISTA nao define (403)', async () => {
    const s = await sessaoDe(
      await criarUsuario(W, {
        nome: 'Bia',
        email: `bia-${sufixo}@escritorio.com`,
      }).then((u) => u.email),
    );
    await enviar('put', s, `/ponto/excecao/${empresaW}`, {
      ativo: true,
      declaracao: Declaracao,
    }).expect(403);
  });

  it('declaracao curta (400) e ausente (400)', async () => {
    const s = await sessaoDe(emailAdmW);
    await enviar('put', s, `/ponto/excecao/${empresaW}`, {
      ativo: true,
      declaracao: 'pouco',
    }).expect(400);
    await enviar('put', s, `/ponto/excecao/${empresaW}`, {
      ativo: true,
    }).expect(400);
  });

  it('empresa com mais de 20 ativos nao liga (409)', async () => {
    const s = await sessaoDe(emailAdmY);
    await enviar('put', s, `/ponto/excecao/${empresaY}`, {
      ativo: true,
      declaracao: Declaracao,
    }).expect(409);
  });

  it('empresa pequena liga e guarda a declaracao', async () => {
    const liga = await configurarW('ON');
    expect(liga.status).toBe(200);
    expect(corpoDe(liga)).toMatchObject({
      ativo: true,
      vigente: true,
      vinculosAtivos: 3,
      limite: 20,
    });
    const s = await sessaoDe(emailAdmW);
    const g = corpoDe(await ler(s, `/ponto/excecao/${empresaW}`).expect(200));
    expect(g.declaracao).toBe(Declaracao);
  });

  it('grava auditoria de quem ligou', async () => {
    const trilha = await tenant.run(W, (tx) =>
      tx.auditoria.findMany({
        where: { escritorioId: W, alvo: { startsWith: 'ConfigPontoExcecao:' } },
        select: { acao: true },
      }),
    );
    expect(trilha.length).toBeGreaterThan(0);
  });

  it('empresa de outro escritorio: 404 (nem existe aqui)', async () => {
    const s = await sessaoDe(emailAdmX);
    await ler(s, `/ponto/excecao/${empresaW}`).expect(404);
    await enviar('put', s, `/ponto/excecao/${empresaW}`, {
      ativo: false,
    }).expect(404);
    // Ativar empresa alheia tambem e 404 (nao 500 de FK).
    await enviar('put', s, `/ponto/excecao/${empresaW}`, {
      ativo: true,
      declaracao: Declaracao,
    }).expect(404);
  });
});

describe('espelho do mes sob o regime', () => {
  beforeAll(async () => {
    const s = await sessaoDe(emailAdmW);
    await enviar('post', s, '/ponto/feriados', {
      dia: '2026-12-04',
      nome: 'Feriado municipal de teste',
    }).expect(201);
    await enviar('put', s, `/ponto/${wa}/2026-12-09`, {
      entrada: '09:00',
      saida: '18:00',
    }).expect(200);
    await enviar('post', s, '/dp/afastamentos', {
      vinculoId: wa,
      especie: 'AUXILIO_DOENCA',
      inicio: '2026-12-02',
      fim: '2026-12-03',
    }).expect(201);
    await enviar('post', s, '/ausencias', {
      vinculoId: wb,
      tipo: 'FALTA',
      inicio: '2026-12-08',
      fim: '2026-12-08',
    }).expect(201);
  });

  async function diasDoVinculo(
    vinculoId: string,
  ): Promise<Map<string, string>> {
    const s = await sessaoDe(emailAdmW);
    const corpo = corpoDe(
      await ler(s, `/ponto/excecao/${empresaW}/dias?mes=2026-12`).expect(200),
    );
    const v = (
      corpo.vinculos as {
        vinculoId: string;
        dias: { dia: string; tipo: string }[];
      }[]
    ).find((x) => x.vinculoId === vinculoId);
    expect(v).toBeTruthy();
    return new Map(v!.dias.map((d) => [d.dia, d.tipo]));
  }

  it('rotula feriado, descanso, afastamento e marcacao do vinculo', async () => {
    const tipos = await diasDoVinculo(wa);
    expect(tipos.get('2026-12-04')).toBe('FERIADO');
    expect(tipos.get('2026-12-05')).toBe('DESCANSO');
    expect(tipos.get('2026-12-02')).toBe('AFASTAMENTO');
    expect(tipos.get('2026-12-03')).toBe('AFASTAMENTO');
    expect(tipos.get('2026-12-09')).toBe('MARCADO');
    expect(tipos.get('2026-12-01')).toBe('PRESUMIDO');
    expect(tipos.get('2026-12-15')).toBe('PRESUMIDO');
  });

  it('ausencia rotula pelo proprio tipo', async () => {
    const tipos = await diasDoVinculo(wb);
    expect(tipos.get('2026-12-08')).toBe('FALTA');
  });

  it('dia util sem nada no vinculo limpo e presumido', async () => {
    const tipos = await diasDoVinculo(wc);
    expect(tipos.get('2026-12-10')).toBe('PRESUMIDO');
    expect(tipos.get('2026-12-13')).toBe('DESCANSO');
  });

  it('janela do mes corta em hoje', async () => {
    const s = await sessaoDe(emailAdmW);
    const corpo = corpoDe(
      await ler(s, `/ponto/excecao/${empresaW}/dias?mes=2026-12`).expect(200),
    );
    const dias = (corpo.vinculos as { dias: { dia: string }[] }[])[0].dias;
    expect(dias.at(-1)!.dia).toBe('2026-12-15');
  });

  it('espelho de empresa alheia: 404', async () => {
    const s = await sessaoDe(emailAdmX);
    await ler(s, `/ponto/excecao/${empresaW}/dias?mes=2026-12`).expect(404);
  });
});

describe('pendencias sob o regime', () => {
  it('com o regime ligado, dia util presumido nao e pendencia', async () => {
    const s = await sessaoDe(emailAdmW);
    const corpo = corpoDe(
      await ler(s, `/ponto/pendencias?empresaClienteId=${empresaW}`).expect(
        200,
      ),
    );
    expect(corpo.itens).toEqual([]);
  });
});

describe('gate nos 20 por dentro do mes', () => {
  beforeAll(async () => {
    for (let i = 0; i < 18; i++) await vinculoDe(W, admW, empresaW); // 3 -> 21
  });

  it('config vira nao vigente sozinha (a lei manda marcar de novo)', async () => {
    const s = await sessaoDe(emailAdmW);
    const corpo = corpoDe(
      await ler(s, `/ponto/excecao/${empresaW}`).expect(200),
    );
    expect(corpo).toMatchObject({
      ativo: true,
      vigente: false,
      vinculosAtivos: 21,
      limite: 20,
    });
  });

  it('espelho para de presumir: dia util limpo vira SEM_REGISTRO', async () => {
    const s = await sessaoDe(emailAdmW);
    const corpo = corpoDe(
      await ler(s, `/ponto/excecao/${empresaW}/dias?mes=2026-12`).expect(200),
    );
    const v = (
      corpo.vinculos as {
        vinculoId: string;
        dias: { dia: string; tipo: string }[];
      }[]
    ).find((x) => x.vinculoId === wc);
    const tipos = new Map(v!.dias.map((d) => [d.dia, d.tipo]));
    expect(tipos.get('2026-12-10')).toBe('SEM_REGISTRO');
    expect(tipos.get('2026-12-09')).toBe('SEM_REGISTRO');
    expect(tipos.get('2026-12-02')).toBe('SEM_REGISTRO');
  });

  it('reativar com 21 ativos: 409; desligar funciona', async () => {
    expect((await configurarW('ON')).status).toBe(409);
    const desliga = await configurarW('OFF');
    expect(desliga.status).toBe(200);
    expect(corpoDe(desliga)).toMatchObject({ ativo: false, vigente: false });
  });

  it('auditoria registrou ligar e desligar', async () => {
    const trilha = await tenant.run(W, (tx) =>
      tx.auditoria.findMany({
        where: { escritorioId: W, alvo: { startsWith: 'ConfigPontoExcecao:' } },
        select: { acao: true },
      }),
    );
    expect(trilha.length).toBeGreaterThanOrEqual(2);
  });
});
