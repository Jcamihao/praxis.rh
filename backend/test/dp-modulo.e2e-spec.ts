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

// Flag DP (plano da fase 1, task 1): modulo assinavel que nao entra na criacao do escritorio,
// rota sob 403 sem o modulo, dependencia de PESSOAS nos dois sentidos — o mesmo contrato da
// flag FOLHA (test/folha-modulo.e2e-spec.ts). A superficie de afastamentos e checklists chega
// nas tasks seguintes do plano (docs/superpowers/plans/2026-12-10-dp-fase-1.md).
const sufixo = randomUUID().slice(0, 8);
const emailAdmA = `dp-adm-a-${sufixo}@escritorio.com`;
const emailAdmB = `dp-adm-b-${sufixo}@escritorio.com`;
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
  A = await criarEscritorio(`DP-A-${sufixo}`);
  B = await criarEscritorio(`DP-B-${sufixo}`);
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

describe('flag DP', () => {
  it('escritorio criado nao ganha DP e a rota responde 403', async () => {
    expect(await ativosDe(B)).toEqual([]);
    const sB = await sessaoDe(emailAdmB);
    const r = await ler(sB, '/dp/health').expect(403);
    const corpo = r.body as Record<string, unknown>;
    expect(corpo.message).toBe('Modulo nao contratado');
  });

  it('ligar DP sem PESSOAS falha (dependencia)', async () => {
    await expect(mudar(A, admA.id, 'DP')).rejects.toBeInstanceOf(
      ConflictException,
    );
  });

  it('com PESSOAS ligado, DP liga e a rota abre', async () => {
    await mudar(A, admA.id, 'PESSOAS');
    await mudar(A, admA.id, 'DP');
    expect(await ativosDe(A)).toEqual(['PESSOAS', 'DP']);
    const s = await sessaoDe(emailAdmA);
    await ler(s, '/dp/health').expect(200);
  });

  it('desligar PESSOAS com DP ligado falha (checagem nos dois sentidos)', async () => {
    await expect(
      mudar(A, admA.id, 'PESSOAS', 'desligar'),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('desligar DP fecha a rota de novo (403), sem apagar nada', async () => {
    await mudar(A, admA.id, 'DP', 'desligar');
    const s = await sessaoDe(emailAdmA);
    await ler(s, '/dp/health').expect(403);
    // PESSOAS seguiu ligado: desligar DP nao tocou na dependencia.
    expect(await ativosDe(A)).toEqual(['PESSOAS']);
  });
});
