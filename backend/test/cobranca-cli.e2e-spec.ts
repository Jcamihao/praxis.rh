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
