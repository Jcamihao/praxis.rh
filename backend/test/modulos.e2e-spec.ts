import { randomUUID } from 'node:crypto';
import {
  ConflictException,
  Controller,
  Get,
  HttpException,
  Module,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { AuditoriaService } from '../src/auditoria/auditoria.service';
import { Papeis, QualquerAutenticado } from '../src/auth/papeis';
import { configurarApp, OPCOES_APP } from '../src/configurar-app';
import { Modulo, ModulosService } from '../src/modulos/modulos.service';
import { RequerModulo } from '../src/modulos/requer-modulo';
import { apagarEscritorios } from './acesso-owner';
import {
  cookieDe,
  criarEscritorio,
  criarUsuario,
  login,
  prisma,
  tenant,
  type UsuarioTeste,
} from './auth-fixtures';

// Integracao com Postgres real (papel praxis_rh_app, sujeito a RLS). Rotas de teste so aqui.
@Controller('teste-modulos')
class TesteModulosController {
  @QualquerAutenticado()
  @RequerModulo('ADMISSAO')
  @Get('admissao')
  admissao() {
    return { ok: true };
  }

  // Papel e modulo juntos: a rota decide papel (PapeisGuard) e modulo (ModuloGuard).
  @Papeis('ADMIN')
  @RequerModulo('PESSOAS')
  @Get('pessoas-so-admin')
  pessoasSoAdmin() {
    return { ok: true };
  }
}

// @RequerModulo no nivel da classe vale para todas as rotas dela.
@RequerModulo('ADMISSAO')
@Controller('teste-modulos-classe')
class TesteModulosClasseController {
  @QualquerAutenticado()
  @Get('a')
  a() {
    return { ok: true };
  }

  @QualquerAutenticado()
  @Get('b')
  b() {
    return { ok: true };
  }
}

@Module({ controllers: [TesteModulosController, TesteModulosClasseController] })
class TesteModulosModule {}

const modulos = new ModulosService(new AuditoriaService());

// Captura a excecao lancada pelo service (tipada): a promessa tem de falhar.
const falha = (p: Promise<unknown>) =>
  p.then(
    () => {
      throw new Error('esperava falha');
    },
    (e: unknown) => e as HttpException,
  );
const sufixo = randomUUID().slice(0, 8);
const emailA = `ana-a-${sufixo}@escritorio.com`;
const emailB = `ana-b-${sufixo}@escritorio.com`;
const emailAnalista = `analista-${sufixo}@escritorio.com`;

let A: string;
let B: string;
let C: string;
let anaA: UsuarioTeste;
let anaB: UsuarioTeste;
let anaC: UsuarioTeste;
let D: string;
let anaD: UsuarioTeste;
let app: NestExpressApplication;

// Liga/desliga pelo service, sob o contexto do escritorio, como a rota faria.
const mudar = (
  escritorioId: string,
  admin: UsuarioTeste,
  modulo: Modulo,
  acao: 'ligar' | 'desligar' = 'ligar',
) =>
  tenant.run(
    escritorioId,
    (tx) => modulos[acao](tx, { escritorioId, usuarioId: admin.id }, modulo),
    { usuarioId: admin.id },
  );

const ativosDe = (escritorioId: string) =>
  tenant.run(escritorioId, (tx) => modulos.ativos(tx, escritorioId));

beforeAll(async () => {
  A = await criarEscritorio(`MA-${sufixo}`);
  B = await criarEscritorio(`MB-${sufixo}`);
  C = await criarEscritorio(`MC-${sufixo}`);
  anaA = await criarUsuario(A, {
    nome: 'Ana A',
    email: emailA,
    papel: 'ADMIN',
  });
  anaB = await criarUsuario(B, {
    nome: 'Ana B',
    email: emailB,
    papel: 'ADMIN',
  });
  anaC = await criarUsuario(C, {
    nome: 'Ana C',
    email: `ana-c-${sufixo}@escritorio.com`,
    papel: 'ADMIN',
  });
  D = await criarEscritorio(`MD-${sufixo}`);
  anaD = await criarUsuario(D, {
    nome: 'Ana D',
    email: `ana-d-${sufixo}@escritorio.com`,
    papel: 'ADMIN',
  });
  await criarUsuario(A, {
    nome: 'Analista A',
    email: emailAnalista,
    papel: 'ANALISTA',
  });
  const mod = await Test.createTestingModule({
    imports: [AppModule, TesteModulosModule],
  }).compile();
  app = mod.createNestApplication<NestExpressApplication>(OPCOES_APP);
  configurarApp(app);
  await app.init();
});

afterAll(async () => {
  await app.close();
  await apagarEscritorios([A, B, C, D]);
  await prisma.$disconnect();
});

describe('trava de rota @RequerModulo', () => {
  it('modulo ausente (escritorio sem linha): 403 com a mensagem exata', async () => {
    const res = await login(app, emailA).expect(200);
    const r = await request(app.getHttpServer())
      .get('/teste-modulos/admissao')
      .set('Cookie', cookieDe(res))
      .expect(403);
    expect(r.body).toEqual({
      statusCode: 403,
      message: 'Modulo nao contratado',
    });
  });

  it('modulo desligado: 403; depois de ligar: 200 (sem novo login)', async () => {
    const res = await login(app, emailA).expect(200);
    const cookie = cookieDe(res);
    await mudar(A, anaA, 'PESSOAS');
    await mudar(A, anaA, 'ADMISSAO');
    await request(app.getHttpServer())
      .get('/teste-modulos/admissao')
      .set('Cookie', cookie)
      .expect(200);
    await mudar(A, anaA, 'ADMISSAO', 'desligar');
    await request(app.getHttpServer())
      .get('/teste-modulos/admissao')
      .set('Cookie', cookie)
      .expect(403);
  });

  it('sem login: 401 mesmo com modulo desligado (JwtAuthGuard antes do ModuloGuard)', async () => {
    await request(app.getHttpServer())
      .get('/teste-modulos/admissao')
      .expect(401);
  });

  it('ANALISTA em rota @Papeis(ADMIN) + @RequerModulo: 403 pelo papel; ADMIN com modulo ligado: 200; ADMIN sem modulo: 403 do modulo', async () => {
    const analista = await login(app, emailAnalista).expect(200);
    await request(app.getHttpServer())
      .get('/teste-modulos/pessoas-so-admin')
      .set('Cookie', cookieDe(analista))
      .expect(403);
    const ana = await login(app, emailA).expect(200);
    await request(app.getHttpServer())
      .get('/teste-modulos/pessoas-so-admin')
      .set('Cookie', cookieDe(ana))
      .expect(200);
    await mudar(A, anaA, 'PESSOAS', 'desligar');
    const r = await request(app.getHttpServer())
      .get('/teste-modulos/pessoas-so-admin')
      .set('Cookie', cookieDe(ana))
      .expect(403);
    expect((r.body as { message: string }).message).toBe(
      'Modulo nao contratado',
    );
    await mudar(A, anaA, 'PESSOAS');
  });

  it('escritorio A liga ADMISSAO: usuario do B continua recusado (403)', async () => {
    await mudar(A, anaA, 'PESSOAS');
    await mudar(A, anaA, 'ADMISSAO');
    const resB = await login(app, emailB).expect(200);
    await request(app.getHttpServer())
      .get('/teste-modulos/admissao')
      .set('Cookie', cookieDe(resB))
      .expect(403);
    await mudar(A, anaA, 'ADMISSAO', 'desligar');
  });
});

describe('guard: contexto vem do token, nunca do pedido', () => {
  it('B sem modulo continua 403 mesmo mandando o escritorioId do A (query, header e rota)', async () => {
    await mudar(A, anaA, 'PESSOAS');
    await mudar(A, anaA, 'ADMISSAO');
    const resB = await login(app, emailB).expect(200);
    const get = (url: string) =>
      request(app.getHttpServer())
        .get(url)
        .set('Cookie', cookieDe(resB))
        .set('x-escritorio-id', A);
    await get(`/teste-modulos/admissao?escritorioId=${A}`).expect(403);
    await get('/teste-modulos/admissao').expect(403);
    await mudar(A, anaA, 'ADMISSAO', 'desligar');
    await mudar(A, anaA, 'PESSOAS', 'desligar');
  });

  it('@RequerModulo na classe vale para todas as rotas (403 desligado, 200 ligado)', async () => {
    const res = await login(app, emailA).expect(200);
    const cookie = cookieDe(res);
    for (const rota of ['a', 'b']) {
      await request(app.getHttpServer())
        .get(`/teste-modulos-classe/${rota}`)
        .set('Cookie', cookie)
        .expect(403);
    }
    await mudar(A, anaA, 'PESSOAS');
    await mudar(A, anaA, 'ADMISSAO');
    for (const rota of ['a', 'b']) {
      await request(app.getHttpServer())
        .get(`/teste-modulos-classe/${rota}`)
        .set('Cookie', cookie)
        .expect(200);
    }
    await mudar(A, anaA, 'ADMISSAO', 'desligar');
    await mudar(A, anaA, 'PESSOAS', 'desligar');
  });
});

// Concorrencia (advisory lock por escritorio). A transacao 1 liga/desliga e SEGURA o COMMIT por
// um tempo; so depois de ela ja ter feito a checagem e a gravacao a transacao 2 comeca. Com o
// lock, a 2 espera a 1 terminar e ve o estado novo; sem o lock, as duas passam pela checagem.
describe('ligar e desligar concorrentes no mesmo escritorio', () => {
  const SEGURA_MS = 400;
  const dorme = (ms: number) => new Promise((r) => setTimeout(r, ms));

  // Roda `primeira` segurando a transacao aberta; `segunda` comeca quando a primeira ja gravou.
  async function corrida(
    esc: string,
    admin: UsuarioTeste,
    primeira: [Modulo, 'ligar' | 'desligar'],
    segunda: [Modulo, 'ligar' | 'desligar'],
  ) {
    let gravou!: () => void;
    const jaGravou = new Promise<void>((r) => (gravou = r));
    const ator = { escritorioId: esc, usuarioId: admin.id };
    const t1 = tenant.run(
      esc,
      async (tx) => {
        await modulos[primeira[1]](tx, ator, primeira[0]);
        gravou();
        await dorme(SEGURA_MS);
      },
      { usuarioId: admin.id },
    );
    await jaGravou;
    const t2 = tenant.run(
      esc,
      (tx) => modulos[segunda[1]](tx, ator, segunda[0]),
      { usuarioId: admin.id },
    );
    return Promise.allSettled([t1, t2]);
  }

  async function zerar(esc: string, admin: UsuarioTeste) {
    await tenant.run(
      esc,
      async (tx) => {
        await tx.moduloEscritorio.updateMany({
          where: { escritorioId: esc },
          data: { ativo: false },
        });
      },
      { usuarioId: admin.id },
    );
  }

  it('ligar ADMISSAO x desligar PESSOAS: nunca termina com ADMISSAO ligado sem PESSOAS', async () => {
    await mudar(D, anaD, 'PESSOAS');
    const [r1, r2] = await corrida(
      D,
      anaD,
      ['ADMISSAO', 'ligar'],
      ['PESSOAS', 'desligar'],
    );
    expect(r1.status).toBe('fulfilled');
    expect(r2.status).toBe('rejected');
    expect((r2 as PromiseRejectedResult).reason).toBeInstanceOf(
      ConflictException,
    );
    expect(await ativosDe(D)).toEqual(['PESSOAS', 'ADMISSAO']);
    await mudar(D, anaD, 'ADMISSAO', 'desligar');
    await zerar(D, anaD);
  });

  it('desligar PESSOAS x ligar ADMISSAO (ordem inversa): a dependencia tambem vale', async () => {
    await mudar(D, anaD, 'PESSOAS');
    const [r1, r2] = await corrida(
      D,
      anaD,
      ['PESSOAS', 'desligar'],
      ['ADMISSAO', 'ligar'],
    );
    expect(r1.status).toBe('fulfilled');
    expect(r2.status).toBe('rejected');
    expect((r2 as PromiseRejectedResult).reason).toBeInstanceOf(
      ConflictException,
    );
    expect(await ativosDe(D)).toEqual([]);
    await zerar(D, anaD);
  });

  it('dois ligar PESSOAS ao mesmo tempo: os dois passam, uma linha so', async () => {
    await zerar(D, anaD);
    const [r1, r2] = await corrida(
      D,
      anaD,
      ['PESSOAS', 'ligar'],
      ['PESSOAS', 'ligar'],
    );
    expect(r1.status).toBe('fulfilled');
    expect(r2.status).toBe('fulfilled');
    expect(await ativosDe(D)).toEqual(['PESSOAS']);
    await zerar(D, anaD);
  });

  it('a segunda transacao espera a primeira (o lock serializa de fato)', async () => {
    const t0 = Date.now();
    const [, r2] = await corrida(
      D,
      anaD,
      ['PESSOAS', 'ligar'],
      ['PESSOAS', 'desligar'],
    );
    expect(r2.status).toBe('fulfilled');
    // A segunda so conclui depois que a primeira soltou a transacao (SEGURA_MS).
    expect(Date.now() - t0).toBeGreaterThanOrEqual(SEGURA_MS - 50);
    await zerar(D, anaD);
  });
});

describe('ligar e desligar (service)', () => {
  it('desligar nao apaga a linha: fica com ativo=false e o dado continua', async () => {
    await mudar(B, anaB, 'PESSOAS');
    await mudar(B, anaB, 'PESSOAS', 'desligar');
    const linhas = await tenant.run(B, (tx) =>
      tx.moduloEscritorio.findMany({
        where: { escritorioId: B, modulo: 'PESSOAS' },
      }),
    );
    expect(linhas).toEqual([
      expect.objectContaining({ modulo: 'PESSOAS', ativo: false }),
    ]);
  });

  it('ligar ADMISSAO sem PESSOAS: 409 e nada gravado', async () => {
    const erro = await falha(mudar(C, anaC, 'ADMISSAO'));
    expect(erro.getStatus()).toBe(409);
    expect(await ativosDe(C)).toEqual([]);
  });

  it('desligar PESSOAS com ADMISSAO ligado: 409 e PESSOAS segue ligado', async () => {
    await mudar(C, anaC, 'PESSOAS');
    await mudar(C, anaC, 'ADMISSAO');
    const erro = await falha(mudar(C, anaC, 'PESSOAS', 'desligar'));
    expect(erro.getStatus()).toBe(409);
    expect(await ativosDe(C)).toEqual(['PESSOAS', 'ADMISSAO']);
  });

  it('depois de desligar ADMISSAO, desligar PESSOAS passa', async () => {
    await mudar(C, anaC, 'ADMISSAO', 'desligar');
    await mudar(C, anaC, 'PESSOAS', 'desligar');
    expect(await ativosDe(C)).toEqual([]);
  });

  it('ligar o mesmo modulo duas vezes e idempotente (sem erro, uma linha)', async () => {
    await mudar(C, anaC, 'PESSOAS');
    await mudar(C, anaC, 'PESSOAS');
    expect(await ativosDe(C)).toEqual(['PESSOAS']);
    const linhas = await tenant.run(C, (tx) =>
      tx.moduloEscritorio.count({
        where: { escritorioId: C, modulo: 'PESSOAS' },
      }),
    );
    expect(linhas).toBe(1);
  });

  it('escritorio A ligar modulo nao liga para o B', async () => {
    await mudar(A, anaA, 'PESSOAS');
    expect(await ativosDe(B)).toEqual([]);
    await mudar(A, anaA, 'PESSOAS', 'desligar');
  });

  it('modulo fora de MODULOS: recusado no service, sem linha criada', async () => {
    await expect(mudar(C, anaC, 'FINANCEIRO' as Modulo)).rejects.toThrow(
      'modulo invalido',
    );
    await expect(
      mudar(C, anaC, 'FINANCEIRO' as Modulo, 'desligar'),
    ).rejects.toThrow('modulo invalido');
    const linhas = await tenant.run(C, (tx) =>
      tx.moduloEscritorio.count({
        where: { escritorioId: C, modulo: { notIn: ['PESSOAS', 'ADMISSAO'] } },
      }),
    );
    expect(linhas).toBe(0);
  });

  it('ligar e desligar gravam auditoria CRIOU/ModuloEscritorio, no escritorio do ator', async () => {
    const trilha = await tenant.run(C, (tx) =>
      tx.auditoria.findMany({
        where: { escritorioId: C, alvo: 'ModuloEscritorio:PESSOAS' },
        select: { acao: true, usuarioId: true },
      }),
    );
    expect(trilha.length).toBeGreaterThanOrEqual(3);
    expect(
      trilha.every((t) => t.acao === 'CRIOU' && t.usuarioId === anaC.id),
    ).toBe(true);
  });
});

describe('GET /auth/eu com modulos', () => {
  it('lista so os modulos ativos do escritorio do usuario', async () => {
    await mudar(A, anaA, 'PESSOAS');
    await mudar(A, anaA, 'ADMISSAO');
    const res = await login(app, emailA).expect(200);
    const eu = await request(app.getHttpServer())
      .get('/auth/eu')
      .set('Cookie', cookieDe(res))
      .expect(200);
    expect((eu.body as { modulos: string[] }).modulos).toEqual([
      'PESSOAS',
      'ADMISSAO',
    ]);
    await mudar(A, anaA, 'ADMISSAO', 'desligar');
    const depois = await request(app.getHttpServer())
      .get('/auth/eu')
      .set('Cookie', cookieDe(res))
      .expect(200);
    expect((depois.body as { modulos: string[] }).modulos).toEqual(['PESSOAS']);
    await mudar(A, anaA, 'PESSOAS', 'desligar');
  });

  it('escritorio sem modulo: modulos = []', async () => {
    const res = await login(app, emailB).expect(200);
    const eu = await request(app.getHttpServer())
      .get('/auth/eu')
      .set('Cookie', cookieDe(res))
      .expect(200);
    expect((eu.body as { modulos: string[] }).modulos).toEqual([]);
  });
});
