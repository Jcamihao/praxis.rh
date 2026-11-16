import { randomUUID } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import { AuditoriaService } from '../src/auditoria/auditoria.service';
import { PrismaService } from '../src/prisma/prisma.service';
import { TenantPrismaService } from '../src/prisma/tenant-prisma.service';
import { apagarEscritorios, comoOwner } from './acesso-owner';

// Serial: TRUNCATE e DELETE de dono mexem na tabela inteira. Integracao exige o dono de verdade.
if (!process.env.DATABASE_URL_OWNER) {
  throw new Error(
    'DATABASE_URL_OWNER ausente: teste de RLS da auditoria exige o papel praxis_rh_owner (ver backend/.env.example)',
  );
}

const app = new PrismaClient({
  datasources: { db: { url: process.env.DATABASE_URL! } },
});
const tenant = new TenantPrismaService(app as unknown as PrismaService);
const auditoria = new AuditoriaService();

const sufixo = randomUUID().slice(0, 8);
const A = randomUUID();
const UA = randomUUID();
const MSG_TRIGGER = /Auditoria é somente acrescentar/;

beforeAll(async () => {
  await tenant.run(A, (tx) =>
    tx.escritorio.create({ data: { id: A, nome: `RLS-A-${sufixo}` } }),
  );
  await tenant.run(A, (tx) =>
    tx.usuario.create({
      data: {
        id: UA,
        escritorioId: A,
        email: `aud-rls-${sufixo}@teste.local`,
        nome: 'Teste',
        senhaHash: 'x',
      },
    }),
  );
  await tenant.run(
    A,
    (tx) =>
      auditoria.registrar(
        tx,
        { escritorioId: A, usuarioId: UA },
        'LOGIN',
        'Usuario',
        UA,
      ),
    { usuarioId: UA },
  );
});

afterAll(async () => {
  await apagarEscritorios([A]);
  await app.$disconnect();
});

// Uma linha de auditoria do escritorio A (criada no beforeAll) para os testes de alteracao.
async function idDaLinha(): Promise<string> {
  const [l] = await tenant.run(A, (tx) => tx.auditoria.findMany());
  return l.id;
}

describe('Auditoria: privilegios e trigger', () => {
  it('praxis_rh_app não consegue UPDATE nem DELETE (privilégio)', async () => {
    await expect(
      tenant.run(A, (tx) =>
        tx.auditoria.updateMany({ data: { acao: 'SAIU' } }),
      ),
    ).rejects.toThrow(/permission denied/);
    await expect(
      tenant.run(A, (tx) =>
        tx.auditoria.deleteMany({ where: { escritorioId: A } }),
      ),
    ).rejects.toThrow(/permission denied/);
  });

  it('dono tampouco: trigger barra UPDATE, DELETE e TRUNCATE', async () => {
    const id = await idDaLinha();
    await expect(
      comoOwner(
        (tx) =>
          tx.auditoria.updateMany({ where: { id }, data: { acao: 'SAIU' } }),
        A,
      ),
    ).rejects.toThrow(MSG_TRIGGER);
    await expect(
      comoOwner((tx) => tx.auditoria.deleteMany({ where: { id } }), A),
    ).rejects.toThrow(MSG_TRIGGER);
    await expect(
      comoOwner((tx) => tx.$executeRawUnsafe('TRUNCATE "Auditoria"'), A),
    ).rejects.toThrow(MSG_TRIGGER);
    // Nada foi alterado nem apagado.
    const ainda = await tenant.run(A, (tx) => tx.auditoria.findMany());
    expect(ainda).toHaveLength(1);
    expect(ainda[0].acao).toBe('LOGIN');
  });

  it('único desvio: DELETE do dono com app.limpeza_de_teste=1', async () => {
    const id = await idDaLinha();
    // Sem a flag na transacao, o dono e barrado (ja provado acima).
    // Com a flag, o DELETE do dono passa, e so ele.
    const apagadas = await comoOwner(async (tx) => {
      await tx.$queryRaw`SELECT set_config('app.limpeza_de_teste', '1', true)`;
      return tx.auditoria.deleteMany({ where: { id } });
    }, A);
    expect(apagadas.count).toBe(1);
    // A flag nao libera UPDATE do dono.
    await tenant.run(
      A,
      (tx) =>
        auditoria.registrar(
          tx,
          { escritorioId: A, usuarioId: UA },
          'LOGIN',
          'Usuario',
          UA,
        ),
      { usuarioId: UA },
    );
    const outraId = await idDaLinha();
    await expect(
      comoOwner(async (tx) => {
        await tx.$queryRaw`SELECT set_config('app.limpeza_de_teste', '1', true)`;
        return tx.auditoria.updateMany({
          where: { id: outraId },
          data: { acao: 'SAIU' },
        });
      }, A),
    ).rejects.toThrow(MSG_TRIGGER);
  });

  it('ENABLE e FORCE ativos em Auditoria (consulta a pg_class)', async () => {
    const [linha] = await app.$queryRaw<
      { relrowsecurity: boolean; relforcerowsecurity: boolean }[]
    >`SELECT relrowsecurity, relforcerowsecurity FROM pg_class
      WHERE relname = 'Auditoria' AND relkind = 'r'`;
    expect(linha).toEqual({
      relrowsecurity: true,
      relforcerowsecurity: true,
    });
  });
});
