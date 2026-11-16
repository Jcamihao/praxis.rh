import { randomUUID } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import { PrismaService } from '../src/prisma/prisma.service';
import { TenantPrismaService } from '../src/prisma/tenant-prisma.service';
import { apagarEscritorios } from './acesso-owner';

// Integracao com Postgres real: sem DATABASE_URL_OWNER falha alto, nunca pula.
if (!process.env.DATABASE_URL_OWNER) {
  throw new Error(
    'DATABASE_URL_OWNER ausente: teste de RLS exige o papel praxis_rh_owner (ver backend/.env.example)',
  );
}

function comLimite1(url: string) {
  const u = new URL(url);
  u.searchParams.set('connection_limit', '1');
  return u.toString();
}

// connection_limit=1: toda consulta reusa a MESMA conexao (prova vazamento de contexto).
const app = new PrismaClient({
  datasources: { db: { url: comLimite1(process.env.DATABASE_URL!) } },
});
const tenant = new TenantPrismaService(app as unknown as PrismaService);

const sufixo = randomUUID().slice(0, 8);
const A = randomUUID();
const B = randomUUID();
const UA = randomUUID();
const UB = randomUUID();
const emailA = `a-${sufixo}@teste.local`;
const emailB = `b-${sufixo}@teste.local`;

function usuario(escritorioId: string, id: string, email: string) {
  return { id, escritorioId, email, nome: 'Teste', senhaHash: 'x' };
}

beforeAll(async () => {
  await tenant.run(A, async (tx) => {
    await tx.escritorio.create({ data: { id: A, nome: `A-${sufixo}` } });
    await tx.usuario.create({ data: usuario(A, UA, emailA) });
  });
  await tenant.run(B, async (tx) => {
    await tx.escritorio.create({ data: { id: B, nome: `B-${sufixo}` } });
    await tx.usuario.create({ data: usuario(B, UB, emailB) });
  });
});

afterAll(async () => {
  await apagarEscritorios([A, B]);
  await app.$disconnect();
});

describe('RLS por escritorio', () => {
  it('sem contexto de tenant, SELECT em Escritorio e Usuario devolve zero linhas', async () => {
    expect(await app.escritorio.findMany()).toEqual([]);
    expect(await app.usuario.findMany()).toEqual([]);
  });

  it('com contexto do escritório A, não vê linha do B', async () => {
    const visto = await tenant.run(A, async (tx) => ({
      escritorios: await tx.escritorio.findMany(),
      usuarios: await tx.usuario.findMany(),
    }));
    expect(visto.escritorios.map((e) => e.id)).toEqual([A]);
    expect(visto.usuarios.map((u) => u.id)).toEqual([UA]);
  });

  it('INSERT de Usuario com escritorioId do B sob contexto A é barrado (WITH CHECK)', async () => {
    // createMany nao usa RETURNING: so o WITH CHECK pode barrar.
    await expect(
      tenant.run(A, (tx) =>
        tx.usuario.createMany({
          data: [usuario(B, randomUUID(), `x-${sufixo}@teste.local`)],
        }),
      ),
    ).rejects.toThrow(/row-level security/);
  });

  it('UPDATE de Usuario do B sob contexto A afeta zero linhas', async () => {
    const r = await tenant.run(A, (tx) =>
      tx.usuario.updateMany({ where: { id: UB }, data: { ativo: false } }),
    );
    expect(r.count).toBe(0);
    const depois = await tenant.run(B, (tx) =>
      tx.usuario.findUniqueOrThrow({ where: { id: UB } }),
    );
    expect(depois.ativo).toBe(true);
  });

  it('FK composta impede Usuario apontar para Escritorio de outro id', async () => {
    // Contexto e linha batem (WITH CHECK passa), mas o Escritorio nao existe: a FK barra.
    const novo = randomUUID();
    await expect(
      tenant.run(novo, (tx) =>
        tx.usuario.createMany({
          data: [usuario(novo, randomUUID(), `f-${sufixo}@teste.local`)],
        }),
      ),
    ).rejects.toThrow(/foreign key/i);
  });

  it('runLogin(email) enxerga só a linha daquele e-mail e nenhuma outra', async () => {
    const vistos = await tenant.runLogin(emailA, (tx) => tx.usuario.findMany());
    expect(vistos.map((u) => u.email)).toEqual([emailA]);
    const outro = await tenant.runLogin(emailB, (tx) => tx.usuario.findMany());
    expect(outro.map((u) => u.email)).toEqual([emailB]);
  });

  it('praxis_rh_app não consegue DELETE em Escritorio', async () => {
    await expect(
      tenant.run(A, (tx) => tx.escritorio.deleteMany({ where: { id: A } })),
    ).rejects.toThrow(/permission denied/);
  });

  it('ENABLE e FORCE ativos nas duas tabelas (consulta a pg_class)', async () => {
    const linhas = await app.$queryRaw<
      {
        relname: string;
        relrowsecurity: boolean;
        relforcerowsecurity: boolean;
      }[]
    >`SELECT relname, relrowsecurity, relforcerowsecurity FROM pg_class
      WHERE relname IN ('Escritorio', 'Usuario') AND relkind = 'r'
      ORDER BY relname`;
    expect(linhas).toEqual([
      {
        relname: 'Escritorio',
        relrowsecurity: true,
        relforcerowsecurity: true,
      },
      { relname: 'Usuario', relrowsecurity: true, relforcerowsecurity: true },
    ]);
  });
});
