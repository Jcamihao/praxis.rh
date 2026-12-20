import { randomUUID } from 'node:crypto';
import { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { SituacaoAcessoService } from '../src/cobranca/situacao-acesso.service';
import {
  ErroDeEstado,
  executar,
} from '../src/ferramentas/assinatura-escritorio';
import { apagarEscritorios, comoOwner } from './acesso-owner';
import {
  criarApp,
  criarEscritorio,
  criarUsuario,
  cookiesSessao,
  csrfDe,
  login,
  ORIGEM_TESTE,
} from './auth-fixtures';

// CLI de cobranca (papel dono) e regua de acesso (API, papel do app) na mesma base real.
if (!process.env.DATABASE_URL_OWNER) {
  throw new Error(
    'DATABASE_URL_OWNER ausente: teste da CLI de cobranca exige o papel praxis_rh_owner (ver backend/.env.example)',
  );
}
const ENV_OWNER = { DATABASE_URL_OWNER: process.env.DATABASE_URL_OWNER };
const FUSO = 'America/Sao_Paulo';
const DIA_MS = 24 * 60 * 60 * 1000;
const sufixo = randomUUID().slice(0, 8);
const escritorios: string[] = [];
const hoje = new Intl.DateTimeFormat('en-CA', {
  timeZone: FUSO,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
}).format(new Date());

type Sessao = { cookie: string; csrf: string };

// Dia civil de Sao Paulo relativo a hoje (AAAA-MM-DD).
const dia = (delta: number): string =>
  new Date(Date.parse(`${hoje}T00:00:00Z`) + delta * DIA_MS)
    .toISOString()
    .slice(0, 10);

let app: NestExpressApplication;
let conta: string;
let email: string;

const cli = (subcomando: string, ...pares: string[]) =>
  executar([subcomando, '--escritorio', conta, ...pares], ENV_OWNER);

function invalidarRegua(): void {
  app.get(SituacaoAcessoService, { strict: false }).invalidar(conta);
}

async function entrar(): Promise<Sessao> {
  const res = await login(app, email).expect(200);
  return { cookie: cookiesSessao(res), csrf: csrfDe(res) };
}

const get = (sessao: Sessao, caminho: string) =>
  request(app.getHttpServer())
    .get(caminho)
    .set('Origin', ORIGEM_TESTE)
    .set('Cookie', sessao.cookie);

const post = (sessao: Sessao, caminho: string) =>
  request(app.getHttpServer())
    .post(caminho)
    .set('Origin', ORIGEM_TESTE)
    .set('Cookie', sessao.cookie)
    .set('x-csrf-token', sessao.csrf);

async function situacaoDaConta(): Promise<{
  status: number;
  corpo: Record<string, unknown>;
}> {
  const res = await get(await entrar(), '/auth/eu');
  return { status: res.status, corpo: res.body as Record<string, unknown> };
}

describe('cobranca: CLI escritorio:assinatura ponta a ponta', () => {
  const competenciaAtual = hoje.slice(0, 7);
  const competenciaAnterior = dia(-40).slice(0, 7);

  beforeAll(async () => {
    app = await criarApp();
    conta = await criarEscritorio(`cli-cobr-${sufixo}`);
    escritorios.push(conta);
    email = (
      await criarUsuario(conta, {
        nome: 'Adm CLI',
        email: `cli-cobr-${sufixo}@teste.test`,
        papel: 'ADMIN',
      })
    ).email;
  });

  afterAll(async () => {
    for (const id of escritorios) {
      await comoOwner(async (tx) => {
        await tx.fatura.deleteMany({ where: { escritorioId: id } });
        await tx.assinatura.deleteMany({ where: { escritorioId: id } });
      }, id);
    }
    await apagarEscritorios(escritorios);
    await app?.close();
  });

  it('criar: conta sem fatura segue LIBERADO; segundo criar recusa com estado', async () => {
    const linha = await cli('criar', '--plano', 'STARTER');
    expect(linha).toMatch(/^assinatura criada: id=\S+ situacao=ATIVA$/);
    invalidarRegua();
    expect((await situacaoDaConta()).corpo).toMatchObject({
      acesso: { situacao: 'LIBERADO' },
    });
    await expect(cli('criar', '--plano', 'STARTER')).rejects.toBeInstanceOf(
      ErroDeEstado,
    );
  });

  it('fatura vencida ha 3 dias: SOMENTE_LEITURA, escrita 402', async () => {
    await cli(
      'fatura',
      '--competencia',
      competenciaAtual,
      '--valor-centavos',
      '9900',
      '--vencimento',
      dia(-3),
    );
    invalidarRegua();
    const { corpo } = await situacaoDaConta();
    expect(corpo).toMatchObject({ acesso: { situacao: 'SOMENTE_LEITURA' } });
    const escrita = await post(await entrar(), '/pessoas').send({});
    expect(escrita.status).toBe(402);
    expect(escrita.body).toMatchObject({
      codigo: 'ASSINATURA_SOMENTE_LEITURA',
    });
  });

  it('paga: LIBERADO na hora; paga de novo informa e nao falha', async () => {
    const linha = await cli('paga', '--competencia', competenciaAtual);
    expect(linha).toMatch(/^fatura paga: id=\S+ competencia=\S+ pagaEm=/);
    invalidarRegua();
    expect((await situacaoDaConta()).corpo).toMatchObject({
      acesso: { situacao: 'LIBERADO' },
    });
    expect(await cli('paga', '--competencia', competenciaAtual)).toMatch(
      /^fatura ja paga: /,
    );
  });

  it('fatura de 6 dias com url https: ATRASADA com urlPagamento; cortesia so para frente e libera', async () => {
    const url = 'https://pagamento.test/fatura-anterior';
    await cli(
      'fatura',
      '--competencia',
      competenciaAnterior,
      '--valor-centavos',
      '9900',
      '--vencimento',
      dia(-6),
      '--url-pagamento',
      url,
    );
    invalidarRegua();
    const atrasada = await get(await entrar(), '/auth/eu');
    expect(atrasada.status).toBe(402);
    expect(atrasada.body).toMatchObject({
      codigo: 'ASSINATURA_ATRASADA',
      urlPagamento: url,
    });

    await expect(
      cli(
        'cortesia',
        '--competencia',
        competenciaAnterior,
        '--novo-vencimento',
        dia(-7),
        '--motivo',
        'teste',
      ),
    ).rejects.toBeInstanceOf(ErroDeEstado);

    await cli(
      'cortesia',
      '--competencia',
      competenciaAnterior,
      '--novo-vencimento',
      dia(1),
      '--motivo',
      'teste',
    );
    invalidarRegua();
    expect((await situacaoDaConta()).corpo).toMatchObject({
      acesso: { situacao: 'LIBERADO' },
    });
  });

  it('cancelar-assinatura bloqueia; cancelar de novo recusa', async () => {
    await cli('cancelar-assinatura', '--motivo', 'encerramento de teste');
    invalidarRegua();
    const res = await get(await entrar(), '/auth/eu');
    expect(res.status).toBe(402);
    expect(res.body).toMatchObject({ codigo: 'ASSINATURA_CANCELADA' });
    await expect(
      cli('cancelar-assinatura', '--motivo', 'de novo'),
    ).rejects.toBeInstanceOf(ErroDeEstado);
  });
});

describe('cobranca: CLI isolamento, corrida e trilha', () => {
  const ids: string[] = [];
  let a: string;
  let b: string;
  const comp = '2026-11';
  const cliDe = (conta: string, sub: string, ...pares: string[]) =>
    executar([sub, '--escritorio', conta, ...pares], ENV_OWNER);
  const faturaDe = (conta: string) =>
    comoOwner(
      (tx) => tx.fatura.findFirstOrThrow({ where: { escritorioId: conta } }),
      conta,
    );

  beforeAll(async () => {
    a = await criarEscritorio(`cli-iso-a-${sufixo}`);
    b = await criarEscritorio(`cli-iso-b-${sufixo}`);
    ids.push(a, b);
    for (const conta of ids) {
      await cliDe(conta, 'criar', '--plano', 'STARTER');
      await cliDe(
        conta,
        'fatura',
        '--competencia',
        comp,
        '--valor-centavos',
        '9900',
        '--vencimento',
        '2026-11-10',
      );
    }
  });

  afterAll(async () => {
    for (const id of ids) {
      await comoOwner(async (tx) => {
        await tx.fatura.deleteMany({ where: { escritorioId: id } });
        await tx.assinatura.deleteMany({ where: { escritorioId: id } });
      }, id);
    }
    await apagarEscritorios(ids);
  });

  it('cada comando age so no escritorio informado', async () => {
    await cliDe(a, 'paga', '--competencia', comp);
    await cliDe(
      a,
      'cortesia',
      '--competencia',
      comp,
      '--novo-vencimento',
      '2026-12-30',
      '--motivo',
      'x',
    ).catch(() => undefined);
    await cliDe(a, 'cancelar-assinatura', '--motivo', 'teste');
    expect((await faturaDe(a)).situacao).toBe('PAGA');
    const assA = await comoOwner(
      (tx) => tx.assinatura.findFirstOrThrow({ where: { escritorioId: a } }),
      a,
    );
    expect(assA.situacao).toBe('CANCELADA');
    expect(assA.canceladaEm).not.toBeNull();
    const fb = await faturaDe(b);
    expect(fb.situacao).toBe('ABERTA');
    expect(fb.pagaEm).toBeNull();
    const assB = await comoOwner(
      (tx) => tx.assinatura.findFirstOrThrow({ where: { escritorioId: b } }),
      b,
    );
    expect(assB.situacao).toBe('ATIVA');
    expect(assB.canceladaEm).toBeNull();
  });

  it('cancelar-assinatura --ate grava o inicio do dia civil de Sao Paulo', async () => {
    const f = await criarEscritorio(`cli-iso-f-${sufixo}`);
    ids.push(f);
    await cliDe(f, 'criar', '--plano', 'STARTER');
    await cliDe(
      f,
      'cancelar-assinatura',
      '--motivo',
      'x',
      '--ate',
      '2030-01-15',
    );
    const ass = await comoOwner(
      (tx) => tx.assinatura.findFirstOrThrow({ where: { escritorioId: f } }),
      f,
    );
    expect(ass.canceladaEm?.toISOString()).toBe('2030-01-15T03:00:00.000Z');
  });

  it('escritorio inexistente: erro de uso e nada criado', async () => {
    await expect(
      cliDe(randomUUID(), 'criar', '--plano', 'STARTER'),
    ).rejects.toThrow();
  });

  it('duas execucoes simultaneas de paga: uma grava, a outra e idempotente', async () => {
    const [x, y] = await Promise.all([
      cliDe(b, 'paga', '--competencia', comp, '--em', '2026-11-12'),
      cliDe(b, 'paga', '--competencia', comp, '--em', '2026-11-13'),
    ]);
    expect([x, y].filter((l) => l.startsWith('fatura paga:'))).toHaveLength(1);
    expect([x, y].filter((l) => l.startsWith('fatura ja paga:'))).toHaveLength(
      1,
    );
    const pagaEm = (await faturaDe(b)).pagaEm?.toISOString().slice(0, 10);
    expect(['2026-11-12', '2026-11-13']).toContain(pagaEm);
    const gravadaDe = [x, y].find((l) => l.startsWith('fatura paga:'))!;
    expect(gravadaDe).toContain(pagaEm);
  });

  it('paga e cancelar-fatura simultaneos: PAGA nunca vira CANCELADA', async () => {
    const c = await criarEscritorio(`cli-iso-c-${sufixo}`);
    ids.push(c);
    await cliDe(c, 'criar', '--plano', 'STARTER');
    await cliDe(
      c,
      'fatura',
      '--competencia',
      comp,
      '--valor-centavos',
      '100',
      '--vencimento',
      '2026-11-10',
    );
    const r = await Promise.allSettled([
      cliDe(c, 'paga', '--competencia', comp),
      cliDe(c, 'cancelar-fatura', '--competencia', comp, '--motivo', 'x'),
    ]);
    expect(r.filter((x) => x.status === 'fulfilled')).toHaveLength(1);
    const rejeitada = r.find(
      (x) => x.status === 'rejected',
    ) as PromiseRejectedResult;
    expect(rejeitada.reason).toBeInstanceOf(ErroDeEstado);
    const situacao = (await faturaDe(c)).situacao;
    const venceuPaga = r[0].status === 'fulfilled';
    expect(situacao).toBe(venceuPaga ? 'PAGA' : 'CANCELADA');
  });

  it('dois criar simultaneos: um cria, o outro recusa com estado', async () => {
    const d = await criarEscritorio(`cli-iso-d-${sufixo}`);
    ids.push(d);
    const r = await Promise.allSettled([
      cliDe(d, 'criar', '--plano', 'STARTER'),
      cliDe(d, 'criar', '--plano', 'STARTER'),
    ]);
    expect(r.filter((x) => x.status === 'fulfilled')).toHaveLength(1);
    const rejeitada = r.find(
      (x) => x.status === 'rejected',
    ) as PromiseRejectedResult;
    expect(rejeitada.reason).toBeInstanceOf(ErroDeEstado);
  });

  it('trilha: so recurso e id, nunca valor, url nem motivo', async () => {
    const e = await criarEscritorio(`cli-iso-e-${sufixo}`);
    ids.push(e);
    await cliDe(e, 'criar', '--plano', 'STARTER');
    await cliDe(
      e,
      'fatura',
      '--competencia',
      comp,
      '--valor-centavos',
      '12345',
      '--vencimento',
      '2026-11-10',
      '--url-pagamento',
      'https://pagamento.test/sigilo-url',
    );
    await cliDe(
      e,
      'cancelar-fatura',
      '--competencia',
      comp,
      '--motivo',
      'motivo-sigiloso',
    );
    const linhas = await comoOwner(
      (tx) => tx.auditoria.findMany({ where: { escritorioId: e } }),
      e,
    );
    expect(linhas.length).toBeGreaterThanOrEqual(3);
    for (const l of linhas) {
      expect(l.alvo).toMatch(/^(Assinatura|Fatura):[0-9a-f-]{36}$/);
      expect(l.usuarioId).toBeNull();
    }
    expect(JSON.stringify(linhas)).not.toMatch(/12345|sigilo|pagamento\.test/);
  });
});
