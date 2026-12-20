import { randomUUID } from 'node:crypto';
import { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { SituacaoAcessoService } from '../src/cobranca/situacao-acesso.service';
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

// Regua de cobranca na API real (Postgres, papel praxis_rh_app). Datas no dia civil de Sao Paulo.
const DIA_MS = 24 * 60 * 60 * 1000;
const FUSO = 'America/Sao_Paulo';
const sufixo = randomUUID().slice(0, 8);
const escritorios: string[] = [];
let app: NestExpressApplication;

type Sessao = { cookie: string; csrf: string };
type Corpo = { acesso: { situacao: string } };

function diaCivil(deltaDias: number): Date {
  const hoje = new Intl.DateTimeFormat('en-CA', {
    timeZone: FUSO,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
  return new Date(Date.parse(`${hoje}T00:00:00Z`) + deltaDias * DIA_MS);
}

async function entrar(email: string): Promise<Sessao> {
  const res = await login(app, email).expect(200);
  return { cookie: cookiesSessao(res), csrf: csrfDe(res) };
}

const comSessao = (sessao: Sessao, req: request.Test) =>
  req.set('Origin', ORIGEM_TESTE).set('Cookie', sessao.cookie);

const get = (sessao: Sessao, caminho: string) =>
  comSessao(sessao, request(app.getHttpServer()).get(caminho));

const post = (sessao: Sessao, caminho: string) =>
  comSessao(sessao, request(app.getHttpServer()).post(caminho)).set(
    'x-csrf-token',
    sessao.csrf,
  );

const renovar = (sessao: Sessao) =>
  comSessao(sessao, request(app.getHttpServer()).post('/auth/renovar'));

function acessoDe(): SituacaoAcessoService {
  return app.get(SituacaoAcessoService, { strict: false });
}

async function assinar(escritorioId: string): Promise<string> {
  const id = randomUUID();
  await comoOwner(
    (tx) =>
      tx.assinatura.create({
        data: { id, escritorioId, plano: 'STARTER', situacao: 'ATIVA' },
      }),
    escritorioId,
  );
  return id;
}

async function abrirFatura(
  escritorioId: string,
  assinaturaId: string,
  vencimentoEm: Date,
): Promise<{ id: string; urlPagamento: string }> {
  const id = randomUUID();
  const urlPagamento = `https://pagamento.test/${id}`;
  await comoOwner(
    (tx) =>
      tx.fatura.create({
        data: {
          id,
          assinaturaId,
          escritorioId,
          competencia: vencimentoEm,
          valorCentavos: 9900,
          vencimentoEm,
          situacao: 'ABERTA',
          urlPagamento,
        },
      }),
    escritorioId,
  );
  return { id, urlPagamento };
}

async function ajustarFatura(
  escritorioId: string,
  faturaId: string,
  dados: { vencimentoEm?: Date; situacao?: string; pagaEm?: Date },
): Promise<void> {
  await comoOwner(
    (tx) => tx.fatura.update({ where: { id: faturaId }, data: dados }),
    escritorioId,
  );
  acessoDe().invalidar(escritorioId);
}

describe('cobranca: regua de acesso (somente leitura, bloqueio, aviso)', () => {
  let conta: string;
  let contaB: string;
  let contaSemAssinatura: string;
  let emailA: string;
  let emailB: string;
  let emailSemAssinatura: string;
  let assinaturaA: string;
  let faturaA: { id: string; urlPagamento: string };

  beforeAll(async () => {
    app = await criarApp();
    conta = await criarEscritorio(`cobr-a-${sufixo}`);
    contaB = await criarEscritorio(`cobr-b-${sufixo}`);
    contaSemAssinatura = await criarEscritorio(`cobr-nula-${sufixo}`);
    escritorios.push(conta, contaB, contaSemAssinatura);
    emailA = (
      await criarUsuario(conta, {
        nome: 'Adm A',
        email: `cobr-a-${sufixo}@teste.test`,
        papel: 'ADMIN',
      })
    ).email;
    emailB = (
      await criarUsuario(contaB, {
        nome: 'Adm B',
        email: `cobr-b-${sufixo}@teste.test`,
        papel: 'ADMIN',
      })
    ).email;
    emailSemAssinatura = (
      await criarUsuario(contaSemAssinatura, {
        nome: 'Adm N',
        email: `cobr-n-${sufixo}@teste.test`,
        papel: 'ADMIN',
      })
    ).email;
    assinaturaA = await assinar(conta);
    await assinar(contaB);
    faturaA = await abrirFatura(conta, assinaturaA, diaCivil(-1));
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

  it('conta sem assinatura segue normal', async () => {
    const sessao = await entrar(emailSemAssinatura);
    const eu = await get(sessao, '/auth/eu').expect(200);
    expect((eu.body as Corpo).acesso).toEqual({
      situacao: 'LIBERADO',
      diasDeAtraso: 0,
      urlPagamento: null,
    });
    expect((await post(sessao, '/pessoas').send({})).status).not.toBe(402);
  });

  it('fatura vencida ha 1 dia: AVISO, escrita normal, /auth/eu mostra AVISO', async () => {
    const sessao = await entrar(emailA);
    const eu = await get(sessao, '/auth/eu').expect(200);
    expect((eu.body as Corpo).acesso).toEqual({
      situacao: 'AVISO',
      diasDeAtraso: 1,
      urlPagamento: faturaA.urlPagamento,
    });
    expect((await post(sessao, '/pessoas').send({})).status).not.toBe(402);
  });

  it('vencida ha 3 dias: GET 200, POST 402 ASSINATURA_SOMENTE_LEITURA; renovar e sair funcionam', async () => {
    await ajustarFatura(conta, faturaA.id, { vencimentoEm: diaCivil(-3) });
    const sessao = await entrar(emailA);
    await get(sessao, '/auth/eu').expect(200);
    const bloqueado = await post(sessao, '/pessoas').send({});
    expect(bloqueado.status).toBe(402);
    expect(bloqueado.body).toMatchObject({
      codigo: 'ASSINATURA_SOMENTE_LEITURA',
    });
    // Exportacao POST passa pelo guard (a rota nao existe: 404, nunca 402).
    const exporta = await post(sessao, `/admissoes/${randomUUID()}/exportar`);
    expect(exporta.status).not.toBe(402);
    await renovar(sessao).expect(204);
    await post(sessao, '/auth/sair').expect(204);
  });

  it('vencida ha 6 dias: tudo 402 ASSINATURA_ATRASADA com urlPagamento; B nao e afetado', async () => {
    await ajustarFatura(conta, faturaA.id, { vencimentoEm: diaCivil(-6) });
    const sessao = await entrar(emailA);
    const eu = await get(sessao, '/auth/eu');
    expect(eu.status).toBe(402);
    expect(eu.body).toMatchObject({
      codigo: 'ASSINATURA_ATRASADA',
      urlPagamento: faturaA.urlPagamento,
    });
    const escrita = await post(sessao, '/pessoas').send({});
    expect(escrita.status).toBe(402);
    expect(escrita.body).toMatchObject({ codigo: 'ASSINATURA_ATRASADA' });
    expect((await get(sessao, '/pessoas')).status).toBe(402);

    const sessaoB = await entrar(emailB);
    const euB = await get(sessaoB, '/auth/eu').expect(200);
    expect((euB.body as Corpo).acesso.situacao).toBe('LIBERADO');
  });

  it('BLOQUEADO: sair e sair-de-todos passam; o resto segue 402 (buscas livres de SOMENTE_LEITURA incluidas)', async () => {
    await ajustarFatura(conta, faturaA.id, { vencimentoEm: diaCivil(-6) });
    await post(await entrar(emailA), '/auth/sair').expect(204);
    await post(await entrar(emailA), '/auth/sair-de-todos').expect(204);

    const sessao = await entrar(emailA);
    const respostas = [
      await get(sessao, '/pessoas'),
      await post(sessao, '/pessoas').send({}),
      await post(sessao, '/pessoas/buscar').send({ termo: 'x' }),
      await post(sessao, '/folha/exportacao').send({}),
    ];
    for (const res of respostas) {
      expect(res.status).toBe(402);
      expect(res.body).toMatchObject({ codigo: 'ASSINATURA_ATRASADA' });
    }
  });

  it('assinatura CANCELADA sem canceladaEm bloqueia (falha fechada)', async () => {
    await comoOwner(
      (tx) =>
        tx.assinatura.update({
          where: { escritorioId: conta },
          data: { situacao: 'CANCELADA', canceladaEm: null },
        }),
      conta,
    );
    await ajustarFatura(conta, faturaA.id, {
      situacao: 'PAGA',
      pagaEm: new Date(),
    });
    const sessao = await entrar(emailA);
    const eu = await get(sessao, '/auth/eu');
    expect(eu.status).toBe(402);
    expect(eu.body).toMatchObject({ codigo: 'ASSINATURA_CANCELADA' });
    await comoOwner(
      (tx) =>
        tx.assinatura.update({
          where: { escritorioId: conta },
          data: { situacao: 'ATIVA' },
        }),
      conta,
    );
    acessoDe().invalidar(conta);
  });

  it('pagamento restaura o acesso na hora (invalidar)', async () => {
    await ajustarFatura(conta, faturaA.id, {
      situacao: 'PAGA',
      pagaEm: new Date(),
    });
    const sessao = await entrar(emailA);
    const eu = await get(sessao, '/auth/eu').expect(200);
    expect((eu.body as Corpo).acesso.situacao).toBe('LIBERADO');
    expect((await post(sessao, '/pessoas').send({})).status).not.toBe(402);
  });
});
