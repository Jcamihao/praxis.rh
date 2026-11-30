import { randomUUID } from 'node:crypto';
import { Controller, Get, HttpException, Module } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { AuditoriaService } from '../src/auditoria/auditoria.service';
import { Papeis } from '../src/auth/papeis';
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

@Module({ controllers: [TesteModulosController] })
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
  await apagarEscritorios([A, B, C]);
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
