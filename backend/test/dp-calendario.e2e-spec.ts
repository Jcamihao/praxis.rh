import { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { AuditoriaService } from '../src/auditoria/auditoria.service';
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
import { randomUUID } from 'node:crypto';

// HTTP real do calendario de obrigacoes (DP fase 3, bloco E). A tabela OBRIGACOES nacional ja
// vem das migrations (FGTS dia 20, DCTFWEB dia 15, AVISO_FERIAS por gozo): painel de
// 2026-12 materializa DCTFWEB (15/12, terca) e FGTS (20/12 e domingo -> recua para 18/12).
const sufixo = randomUUID().slice(0, 8);
const emailAdmD = `adm-dc-${sufixo}@escritorio.com`;
const emailAnaD = `ana-dc-${sufixo}@escritorio.com`;
const emailAudD = `aud-dc-${sufixo}@escritorio.com`;
const emailAdmE = `adm-dce-${sufixo}@escritorio.com`;
const emailAdmG = `adm-dcg-${sufixo}@escritorio.com`;
const modulos = new ModulosService(new AuditoriaService());

let D: string; // DP + PONTO ligados
let E: string; // DP ligado (para o 404 de empresa alheia)
let G: string; // sem DP (para o 403 de modulo)
let empresaD: string;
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

const painel = (s: Sessao, competencia = '2026-12') =>
  ler(s, `/dp/calendario/${empresaD}/${competencia}`);

const putEstado = (
  s: Sessao,
  codigo: string,
  estado: string,
  competencia = '2026-12',
) =>
  enviar('put', s, `/dp/calendario/${empresaD}/${competencia}/${codigo}`, {
    estado,
  });

async function trilha(): Promise<{ acao: string; alvo: string }[]> {
  return tenant.run(D, (tx) =>
    tx.auditoria.findMany({
      where: { escritorioId: D, alvo: { startsWith: 'ObrigacaoCalendario:' } },
      select: { acao: true, alvo: true },
    }),
  );
}

let admD: Sessao;

beforeAll(async () => {
  app = await criarApp();
  D = await criarEscritorio(`DC-${sufixo}`);
  E = await criarEscritorio(`DCE-${sufixo}`);
  G = await criarEscritorio(`DCG-${sufixo}`);
  const admDId = (
    await criarUsuario(D, { nome: 'Adm D', email: emailAdmD, papel: 'ADMIN' })
  ).id;
  const anaDId = (
    await criarUsuario(D, {
      nome: 'Ana D',
      email: emailAnaD,
      papel: 'ANALISTA',
    })
  ).id;
  await criarUsuario(D, { nome: 'Aud D', email: emailAudD, papel: 'ANALISTA' });
  const admEId = (
    await criarUsuario(E, { nome: 'Adm E', email: emailAdmE, papel: 'ADMIN' })
  ).id;
  const admGId = (
    await criarUsuario(G, { nome: 'Adm G', email: emailAdmG, papel: 'ADMIN' })
  ).id;
  empresaD = randomUUID();
  await tenant.run(D, (tx) =>
    tx.empresaCliente.create({
      data: {
        id: empresaD,
        escritorioId: D,
        nome: 'ED',
        cnpj: '22222333000182',
      },
    }),
  );
  for (const [esc, usu, mods] of [
    [D, admDId, ['PESSOAS', 'PONTO', 'DP']],
    [E, admEId, ['PESSOAS', 'DP']],
    [G, admGId, ['PESSOAS']],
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
  // Ana (analista do DP) tambem precisa do modulo ligado no usuario. Auditoria exige
  // usuarioId do contexto == ator: liga na propria identidade dela (atalho de teste).
  await tenant.run(
    D,
    async (tx) => {
      await modulos.ligar(tx, { escritorioId: D, usuarioId: anaDId }, 'DP');
      await modulos.ligar(
        tx,
        { escritorioId: D, usuarioId: anaDId },
        'PESSOAS',
      );
    },
    { usuarioId: anaDId },
  );
  admD = await sessaoDe(emailAdmD);
});

afterAll(async () => {
  await app.close();
  await apagarEscritorios([D, E, G]);
  await prisma.$disconnect();
});

describe('painel do calendario', () => {
  it('exige modulo DP', async () => {
    const sG = await sessaoDe(emailAdmG);
    const r = await ler(sG, `/dp/calendario/${empresaD}/2026-12`).expect(403);
    expect(corpoDe(r).message).toBe('Modulo nao contratado');
  });

  it('materializa o mes a partir da tabela (FGTS recua do domingo)', async () => {
    const corpo = corpoDe(await painel(admD).expect(200));
    expect(corpo.competencia).toBe('2026-12');
    const linhas = corpo.linhas as Record<string, unknown>[];
    expect(linhas.map((l) => l.codigo)).toEqual(['DCTFWEB', 'FGTS']);
    expect(linhas[0]).toMatchObject({
      vencimento: '2026-12-15',
      estado: 'A_FAZER',
      conferidoEm: null,
      transmitidoEm: null,
    });
    expect(linhas[1]).toMatchObject({
      vencimento: '2026-12-18',
      estado: 'A_FAZER',
    });
    const gravadas = await tenant.run(D, (tx) =>
      tx.obrigacaoCalendario.count({
        where: { escritorioId: D, competencia: '2026-12' },
      }),
    );
    expect(gravadas).toBe(2);
  });

  it('segundo GET nao duplica', async () => {
    await painel(admD).expect(200);
    await painel(admD).expect(200);
    const gravadas = await tenant.run(D, (tx) =>
      tx.obrigacaoCalendario.count({
        where: { escritorioId: D, competencia: '2026-12' },
      }),
    );
    expect(gravadas).toBe(2);
  });

  it('competencia invalida: 400; empresa alheia ou inexistente: 404', async () => {
    await ler(admD, `/dp/calendario/${empresaD}/2026-13`).expect(400);
    await ler(admD, `/dp/calendario/${empresaD}/202612`).expect(400);
    const sE = await sessaoDe(emailAdmE);
    await ler(sE, `/dp/calendario/${empresaD}/2026-12`).expect(404);
    await ler(admD, `/dp/calendario/${randomUUID()}/2026-12`).expect(404);
  });

  it('feriado do escritorio empurra o vencimento para tras', async () => {
    await enviar('post', admD, '/ponto/feriados', {
      dia: '2027-01-20',
      nome: 'Teste de recuo',
    }).expect(201);
    const corpo = corpoDe(await painel(admD, '2027-01').expect(200));
    const fgts = (corpo.linhas as Record<string, unknown>[]).find(
      (l) => l.codigo === 'FGTS',
    );
    expect(fgts).toMatchObject({ vencimento: '2027-01-19', estado: 'A_FAZER' });
  });
});

describe('maquina de estados', () => {
  let anaD: Sessao;
  beforeAll(async () => {
    anaD = await sessaoDe(emailAnaD);
  });

  it('conferir marca papel, hora e auditoria', async () => {
    const antes = await trilha();
    const corpo = corpoDe(
      await putEstado(anaD, 'FGTS', 'CONFERIDO').expect(200),
    );
    expect(corpo).toMatchObject({ codigo: 'FGTS', estado: 'CONFERIDO' });
    expect(typeof corpo.conferidoEm).toBe('string');
    expect(corpo.conferidoPorId).toBeTruthy();
    const depois = await trilha();
    expect(depois.length).toBe(antes.length + 1);
    expect(depois.some((t) => t.alvo.endsWith(':2026-12:FGTS'))).toBe(true);
  });

  it('repetir o mesmo estado e idempotente (sem auditoria nova)', async () => {
    const antes = await trilha();
    await putEstado(anaD, 'FGTS', 'CONFERIDO').expect(200);
    expect((await trilha()).length).toBe(antes.length);
  });

  it('transmitir sem conferir e proibida (409)', async () => {
    await putEstado(anaD, 'DCTFWEB', 'TRANSMITIDO').expect(409);
  });

  it('CONFERIDO -> TRANSMITIDO; desfazer transcricao so o ADMIN', async () => {
    await putEstado(anaD, 'FGTS', 'TRANSMITIDO').expect(200);
    await putEstado(anaD, 'FGTS', 'CONFERIDO').expect(409);
    const corpo = corpoDe(
      await putEstado(admD, 'FGTS', 'CONFERIDO').expect(200),
    );
    expect(corpo).toMatchObject({ estado: 'CONFERIDO', transmitidoEm: null });
    expect(corpo.conferidoEm).toBeTruthy(); // conferencia antiga conservada
  });

  it('TRANSMITIDO nao cai direto a A_FAZER nem para o ADMIN', async () => {
    await putEstado(admD, 'FGTS', 'TRANSMITIDO').expect(200);
    await putEstado(admD, 'FGTS', 'A_FAZER').expect(409);
    // volta honesta: TRANSMITIDO -> CONFERIDO -> A_FAZER
    await putEstado(admD, 'FGTS', 'CONFERIDO').expect(200);
    await putEstado(admD, 'FGTS', 'A_FAZER').expect(200);
  });

  it('body e codigo malformados: 400', async () => {
    await putEstado(anaD, 'FGTS', 'FEITO').expect(400);
    await enviar('put', anaD, `/dp/calendario/${empresaD}/2026-12/fgts`, {
      estado: 'CONFERIDO',
    }).expect(400); // minusculo nao e codigo de tabela
    await putEstado(anaD, 'NAO_EXISTE', 'CONFERIDO').expect(404);
  });
});

describe('responsavel', () => {
  let audDId: string;
  beforeAll(async () => {
    const usuarios = await tenant.run(D, (tx) =>
      tx.usuario.findMany({
        where: { escritorioId: D, email: emailAudD },
        select: { id: true },
      }),
    );
    audDId = usuarios[0].id;
  });

  it('poem e limpam o responsavel (auditado); usuario de fora nao vale', async () => {
    const corpo = corpoDe(
      await enviar(
        'put',
        admD,
        `/dp/calendario/${empresaD}/2026-12/FGTS/responsavel`,
        { responsavelId: audDId },
      ).expect(200),
    );
    expect(corpo.responsavelId).toBe(audDId);
    const antes = await trilha();
    const limpo = corpoDe(
      await enviar(
        'put',
        admD,
        `/dp/calendario/${empresaD}/2026-12/FGTS/responsavel`,
        { responsavelId: null },
      ).expect(200),
    );
    expect(limpo.responsavelId).toBeNull();
    expect((await trilha()).length).toBe(antes.length + 1);
    const sE = await sessaoDe(emailAdmE);
    const intrusos = await tenant.run(E, (tx) =>
      tx.usuario.findMany({
        where: { escritorioId: E },
        select: { id: true },
        take: 1,
      }),
    );
    await enviar(
      'put',
      admD,
      `/dp/calendario/${empresaD}/2026-12/FGTS/responsavel`,
      { responsavelId: intrusos[0].id },
    ).expect(400);
    await enviar(
      'put',
      sE,
      `/dp/calendario/${empresaD}/2026-12/FGTS/responsavel`,
      { responsavelId: audDId },
    ).expect(404);
  });
});
