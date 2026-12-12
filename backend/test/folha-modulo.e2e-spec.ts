import { randomUUID } from 'node:crypto';
import { ConflictException } from '@nestjs/common';
import { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { AuditoriaService } from '../src/auditoria/auditoria.service';
import { Modulo, ModulosService } from '../src/modulos/modulos.service';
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
  type UsuarioTeste,
} from './auth-fixtures';

// Flag FOLHA: modulo assinavel que nao entra na criacao do escritorio, rota sob 403 sem o modulo,
// dependencia de PESSOAS nos dois sentidos. A superficie de calculo vem nas tasks seguintes do
// plano (docs/superpowers/plans/2026-12-07-folha-fase-a.md).
const sufixo = randomUUID().slice(0, 8);
const emailAdmA = `adm-fa-${sufixo}@escritorio.com`;
const emailAdmB = `adm-fb-${sufixo}@escritorio.com`;
const modulos = new ModulosService(new AuditoriaService());

let A: string;
let B: string;
let admA: UsuarioTeste;
let app: NestExpressApplication;

type Sessao = { cookie: string; csrf: string };

const mudar = (
  escritorioId: string,
  adminId: string,
  modulo: Modulo,
  acao: 'ligar' | 'desligar' = 'ligar',
) =>
  tenant.run(
    escritorioId,
    (tx) => modulos[acao](tx, { escritorioId, usuarioId: adminId }, modulo),
    { usuarioId: adminId },
  );

const ativosDe = (escritorioId: string) =>
  tenant.run(escritorioId, (tx) => modulos.ativos(tx, escritorioId));

async function sessaoDe(email: string): Promise<Sessao> {
  const res = await login(app, email).expect(200);
  return { cookie: cookiesSessao(res), csrf: csrfDe(res) };
}

const ler = (s: Sessao, caminho: string) =>
  request(app.getHttpServer())
    .get(caminho)
    .set('Cookie', s.cookie)
    .set('Origin', ORIGEM_TESTE);

beforeAll(async () => {
  A = await criarEscritorio(`FA-${sufixo}`);
  B = await criarEscritorio(`FB-${sufixo}`);
  admA = await criarUsuario(A, {
    nome: 'Adm A',
    email: emailAdmA,
    papel: 'ADMIN',
  });
  await criarUsuario(B, { nome: 'Adm B', email: emailAdmB, papel: 'ADMIN' });
  app = await criarApp();
});

afterAll(async () => {
  await app.close();
  await apagarEscritorios([A, B]);
  await prisma.$disconnect();
});

describe('flag FOLHA', () => {
  it('escritorio criado nao ganha FOLHA e a rota responde 403', async () => {
    expect(await ativosDe(B)).toEqual([]);
    const sB = await sessaoDe(emailAdmB);
    const r = await ler(sB, '/folha/health').expect(403);
    const corpo = r.body as Record<string, unknown>;
    expect(corpo.message).toBe('Modulo nao contratado');
  });

  it('ligar FOLHA sem PESSOAS falha (dependencia)', async () => {
    await expect(mudar(A, admA.id, 'FOLHA')).rejects.toBeInstanceOf(
      ConflictException,
    );
  });

  it('com PESSOAS ligado, FOLHA liga e a rota abre', async () => {
    await mudar(A, admA.id, 'PESSOAS');
    await mudar(A, admA.id, 'FOLHA');
    expect(await ativosDe(A)).toEqual(['PESSOAS', 'FOLHA']);
    const s = await sessaoDe(emailAdmA);
    await ler(s, '/folha/health').expect(200);
  });

  it('desligar PESSOAS com FOLHA ligada falha (checagem nos dois sentidos)', async () => {
    await expect(
      mudar(A, admA.id, 'PESSOAS', 'desligar'),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('desligar FOLHA fecha a rota de novo (403), sem apagar nada', async () => {
    await mudar(A, admA.id, 'FOLHA', 'desligar');
    const s = await sessaoDe(emailAdmA);
    await ler(s, '/folha/health').expect(403);
    // PESSOAS seguiu ligado: desligar FOLHA nao tocou na dependencia.
    expect(await ativosDe(A)).toEqual(['PESSOAS']);
  });
});
