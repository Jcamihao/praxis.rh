import { randomUUID } from 'node:crypto';
import { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { hojeEmSaoPaulo } from '../src/comum/datas';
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

// HTTP real: rotas de lembrete, papel, CSRF, isolamento entre escritorios, 403 de apagar, idempotencia.
const sufixo = randomUUID().slice(0, 8);
const emailAnaA = `ana-l-${sufixo}@escritorio.com`;
const emailBiaA = `bia-l-${sufixo}@escritorio.com`;
const emailAdmA = `adm-l-${sufixo}@escritorio.com`;
const emailAdmB = `adm-lb-${sufixo}@escritorio.com`;
const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const CHAVES_DTO = [
  'admissaoId',
  'atrasado',
  'concluidoEm',
  'criadoEm',
  'diasAteVencer',
  'id',
  'situacao',
  'titulo',
  'venceEm',
];

let A: string;
let B: string;
let app: NestExpressApplication;

type Sessao = { cookie: string; csrf: string };
const corpoDe = (r: { body: unknown }): Record<string, unknown> =>
  r.body as Record<string, unknown>;
type Dto = {
  id: string;
  titulo: string;
  venceEm: string;
  admissaoId: string | null;
  situacao: 'ABERTO' | 'CONCLUIDO';
  atrasado: boolean;
  diasAteVencer: number;
  concluidoEm: string | null;
};

async function sessaoDe(email: string): Promise<Sessao> {
  const res = await login(app, email).expect(200);
  return { cookie: cookiesSessao(res), csrf: csrfDe(res) };
}

const enviar = (
  metodo: 'post' | 'patch' | 'delete',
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

// Dia civil de Sao Paulo somado a n dias (texto AAAA-MM-DD).
function diaMais(n: number): string {
  const d = new Date(`${hojeEmSaoPaulo()}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

async function criarLembrete(
  s: Sessao,
  corpo: Record<string, unknown>,
): Promise<Dto> {
  const r = await enviar('post', s, '/lembretes', corpo).expect(201);
  return r.body as Dto;
}

beforeAll(async () => {
  A = await criarEscritorio(`LA-${sufixo}`);
  B = await criarEscritorio(`LB-${sufixo}`);
  await criarUsuario(A, { nome: 'Ana A', email: emailAnaA });
  await criarUsuario(A, { nome: 'Bia A', email: emailBiaA });
  await criarUsuario(A, {
    nome: 'Adm A',
    email: emailAdmA,
    papel: 'ADMIN',
  });
  await criarUsuario(B, {
    nome: 'Adm B',
    email: emailAdmB,
    papel: 'ADMIN',
  });
  app = await criarApp();
});

afterAll(async () => {
  await app.close();
  await apagarEscritorios([A, B]);
  await prisma.$disconnect();
});

describe('autenticacao e cabecalhos', () => {
  it('sem cookie: 401', async () => {
    await request(app.getHttpServer())
      .post('/lembretes')
      .send({ titulo: 'x', venceEm: diaMais(0) })
      .expect(401);
  });

  it('POST sem CSRF: recusado (403)', async () => {
    const s = await sessaoDe(emailAnaA);
    await request(app.getHttpServer())
      .post('/lembretes')
      .set('Cookie', s.cookie)
      .set('Origin', ORIGEM_TESTE)
      .send({ titulo: 'x', venceEm: diaMais(0) })
      .expect(403);
  });

  it('respostas trazem Cache-Control no-store', async () => {
    const s = await sessaoDe(emailAnaA);
    const r = await ler(s, '/lembretes').expect(200);
    expect(r.headers['cache-control']).toBe('no-store');
  });
});

describe('POST /lembretes', () => {
  it('ANALISTA cria: 201 com exatamente as chaves do DTO e nenhum dado de usuario', async () => {
    const s = await sessaoDe(emailAnaA);
    const r = await enviar('post', s, '/lembretes', {
      titulo: '  cobrar RG da Ana  ',
      venceEm: diaMais(3),
    }).expect(201);
    const dto = r.body as Dto;
    expect(Object.keys(dto).sort()).toEqual(CHAVES_DTO);
    expect(dto.id).toMatch(UUID_RE);
    expect(dto.titulo).toBe('cobrar RG da Ana');
    expect(dto.situacao).toBe('ABERTO');
    expect(dto.diasAteVencer).toBe(3);
    expect(dto.atrasado).toBe(false);
    expect(JSON.stringify(dto)).not.toContain(emailAnaA);
  });

  it('titulo so com espacos: 400 (mensagem em portugues, sem o valor)', async () => {
    const s = await sessaoDe(emailAnaA);
    const r = await enviar('post', s, '/lembretes', {
      titulo: '   ',
      venceEm: diaMais(0),
    }).expect(400);
    expect(JSON.stringify(corpoDe(r))).not.toContain('   ');
  });

  it('data inexistente (2026-02-30): 400', async () => {
    const s = await sessaoDe(emailAnaA);
    await enviar('post', s, '/lembretes', {
      titulo: 'x',
      venceEm: '2026-02-30',
    }).expect(400);
  });

  it('campo a mais (escritorioId do cliente): 400 pelo whitelist', async () => {
    const s = await sessaoDe(emailAnaA);
    await enviar('post', s, '/lembretes', {
      titulo: 'x',
      venceEm: diaMais(0),
      escritorioId: B,
    }).expect(400);
  });

  it('admissao de outro escritorio: 404 generico', async () => {
    const s = await sessaoDe(emailAnaA);
    const r = await enviar('post', s, '/lembretes', {
      titulo: 'x',
      venceEm: diaMais(0),
      admissaoId: randomUUID(),
    }).expect(404);
    expect(corpoDe(r).message).toBe('nao encontrado');
  });
});

describe('GET /lembretes e resumo (rota antes de :id)', () => {
  let meu: Dto;
  let outroEsc: Dto;

  beforeAll(async () => {
    const sAna = await sessaoDe(emailAnaA);
    const sAdmB = await sessaoDe(emailAdmB);
    meu = await criarLembrete(sAna, {
      titulo: 'lista-A',
      venceEm: diaMais(-2),
    });
    outroEsc = await criarLembrete(sAdmB, {
      titulo: 'lista-B',
      venceEm: diaMais(0),
    });
  });

  it('lista so do proprio escritorio (B nao aparece em A)', async () => {
    const s = await sessaoDe(emailBiaA);
    const r = await ler(s, '/lembretes').expect(200);
    const ids = (corpoDe(r).itens as Dto[]).map((i) => i.id);
    expect(ids).toContain(meu.id);
    expect(ids).not.toContain(outroEsc.id);
  });

  it('atrasado = true para aberto vencido, e diasAteVencer negativo', async () => {
    const s = await sessaoDe(emailBiaA);
    const r = await ler(s, '/lembretes').expect(200);
    const achado = (corpoDe(r).itens as Dto[]).find((i) => i.id === meu.id)!;
    expect(achado.atrasado).toBe(true);
    expect(achado.diasAteVencer).toBe(-2);
  });

  it('GET /lembretes/resumo: 200 com as tres contagens, nunca 400 de UUID', async () => {
    const s = await sessaoDe(emailAnaA);
    const r = await ler(s, '/lembretes/resumo').expect(200);
    expect(Object.keys(corpoDe(r)).sort()).toEqual([
      'atrasados',
      'hoje',
      'proximos7Dias',
    ]);
    expect(corpoDe(r).atrasados).toBeGreaterThanOrEqual(1);
  });

  it('situacao invalida: 400', async () => {
    const s = await sessaoDe(emailAnaA);
    await ler(s, '/lembretes?situacao=QUALQUER').expect(400);
  });
});

describe('PATCH, concluir e reabrir', () => {
  it('PATCH com titulo: 200; corpo vazio: 400; de outro escritorio: 404', async () => {
    const s = await sessaoDe(emailAnaA);
    const a = await criarLembrete(s, { titulo: 'antes', venceEm: diaMais(1) });
    const ok = await enviar('patch', s, `/lembretes/${a.id}`, {
      titulo: 'depois',
    }).expect(200);
    expect(corpoDe(ok).titulo).toBe('depois');
    await enviar('patch', s, `/lembretes/${a.id}`, {}).expect(400);
    const sB = await sessaoDe(emailAdmB);
    await enviar('patch', sB, `/lembretes/${a.id}`, { titulo: 'x' }).expect(
      404,
    );
  });

  it('concluir e concluir de novo: mesmo concluidoEm; reabrir volta a aberto', async () => {
    const s = await sessaoDe(emailAnaA);
    const a = await criarLembrete(s, { titulo: 'idem', venceEm: diaMais(0) });
    const primeira = await enviar(
      'post',
      s,
      `/lembretes/${a.id}/concluir`,
    ).expect(200);
    expect(corpoDe(primeira).situacao).toBe('CONCLUIDO');
    const segunda = await enviar(
      'post',
      s,
      `/lembretes/${a.id}/concluir`,
    ).expect(200);
    expect(corpoDe(segunda).concluidoEm).toBe(corpoDe(primeira).concluidoEm);
    const reaberto = await enviar(
      'post',
      s,
      `/lembretes/${a.id}/reabrir`,
    ).expect(200);
    expect(corpoDe(reaberto).situacao).toBe('ABERTO');
    expect(corpoDe(reaberto).concluidoEm).toBeNull();
  });

  it('concluir de outro escritorio: 404', async () => {
    const s = await sessaoDe(emailAnaA);
    const a = await criarLembrete(s, { titulo: 'so-A', venceEm: diaMais(0) });
    const sB = await sessaoDe(emailAdmB);
    await enviar('post', sB, `/lembretes/${a.id}/concluir`).expect(404);
  });
});

describe('DELETE /lembretes/:id', () => {
  it('ANALISTA que nao criou: 403 e o lembrete continua', async () => {
    const sAna = await sessaoDe(emailAnaA);
    const a = await criarLembrete(sAna, {
      titulo: 'da-ana',
      venceEm: diaMais(0),
    });
    const sBia = await sessaoDe(emailBiaA);
    await enviar('delete', sBia, `/lembretes/${a.id}`).expect(403);
    const r = await ler(sAna, '/lembretes').expect(200);
    expect((corpoDe(r).itens as Dto[]).map((i) => i.id)).toContain(a.id);
  });

  it('quem criou: 204', async () => {
    const s = await sessaoDe(emailAnaA);
    const a = await criarLembrete(s, {
      titulo: 'apaga-eu',
      venceEm: diaMais(0),
    });
    await enviar('delete', s, `/lembretes/${a.id}`).expect(204);
  });

  it('ADMIN apaga o de outro usuario: 204', async () => {
    const sAna = await sessaoDe(emailAnaA);
    const a = await criarLembrete(sAna, {
      titulo: 'apaga-admin',
      venceEm: diaMais(0),
    });
    const sAdm = await sessaoDe(emailAdmA);
    await enviar('delete', sAdm, `/lembretes/${a.id}`).expect(204);
  });

  it('id de outro escritorio: 404, nao 403', async () => {
    const sAna = await sessaoDe(emailAnaA);
    const a = await criarLembrete(sAna, {
      titulo: 'nao-e-de-B',
      venceEm: diaMais(0),
    });
    const sAdmB = await sessaoDe(emailAdmB);
    await enviar('delete', sAdmB, `/lembretes/${a.id}`).expect(404);
  });
});

describe('auditoria sem titulo', () => {
  it('cada acao grava linha em Lembrete:<id> e o titulo nao aparece na trilha', async () => {
    const s = await sessaoDe(emailAnaA);
    const a = await criarLembrete(s, {
      titulo: 'TITULO-SECRETO-9',
      venceEm: diaMais(0),
    });
    await enviar('post', s, `/lembretes/${a.id}/concluir`).expect(200);
    const trilha = await tenant.run(A, (tx) =>
      tx.auditoria.findMany({
        where: { alvo: `Lembrete:${a.id}` },
        orderBy: { em: 'asc' },
      }),
    );
    expect(trilha.map((l) => l.acao)).toEqual(['CRIOU', 'CONCLUIU']);
    expect(JSON.stringify(trilha)).not.toContain('TITULO-SECRETO-9');
  });
});
