import { randomUUID } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import { AuditoriaService } from '../src/auditoria/auditoria.service';
import { PrismaService } from '../src/prisma/prisma.service';
import { TenantPrismaService } from '../src/prisma/tenant-prisma.service';
import { apagarEscritorios } from './acesso-owner';

// Integracao com Postgres real: sem DATABASE_URL_OWNER falha alto, nunca pula.
// Limpeza das linhas de teste usa o papel dono (apagarEscritorios), por isso o aviso.
if (!process.env.DATABASE_URL_OWNER) {
  throw new Error(
    'DATABASE_URL_OWNER ausente: teste de auditoria exige o papel praxis_rh_owner (ver backend/.env.example)',
  );
}

const app = new PrismaClient({
  datasources: { db: { url: process.env.DATABASE_URL! } },
});
const tenant = new TenantPrismaService(app as unknown as PrismaService);
const auditoria = new AuditoriaService();

const sufixo = randomUUID().slice(0, 8);
const A = randomUUID();
const B = randomUUID();
const UA = randomUUID();
const UB = randomUUID();

beforeAll(async () => {
  await tenant.run(A, (tx) =>
    tx.escritorio.create({ data: { id: A, nome: `A-${sufixo}` } }),
  );
  await tenant.run(A, (tx) =>
    tx.usuario.create({
      data: {
        id: UA,
        escritorioId: A,
        email: `aud-a-${sufixo}@teste.local`,
        nome: 'Teste',
        senhaHash: 'x',
      },
    }),
  );
  await tenant.run(B, (tx) =>
    tx.escritorio.create({ data: { id: B, nome: `B-${sufixo}` } }),
  );
  await tenant.run(B, (tx) =>
    tx.usuario.create({
      data: {
        id: UB,
        escritorioId: B,
        email: `aud-b-${sufixo}@teste.local`,
        nome: 'Teste',
        senhaHash: 'x',
      },
    }),
  );
});

afterAll(async () => {
  await apagarEscritorios([A, B]);
  await app.$disconnect();
});

describe('AuditoriaService com Postgres real', () => {
  it('registrar grava a linha com o escritório e o usuário do contexto', async () => {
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
    const linhas = await tenant.run(A, (tx) => tx.auditoria.findMany());
    expect(linhas).toHaveLength(1);
    expect(linhas[0]).toMatchObject({
      escritorioId: A,
      usuarioId: UA,
      acao: 'LOGIN',
      alvo: `Usuario:${UA}`,
    });
    expect(linhas[0].em).toBeInstanceOf(Date);
  });

  it('se a ação falha depois de registrar, a transação desfaz a trilha', async () => {
    await expect(
      tenant.run(A, async (tx) => {
        await auditoria.registrar(
          tx,
          { escritorioId: A, usuarioId: null },
          'CRIOU',
          'Escritorio',
          A,
        );
        throw new Error('falha de proposito depois da trilha');
      }),
    ).rejects.toThrow('falha de proposito');
    const linhas = await tenant.run(A, (tx) =>
      tx.auditoria.count({ where: { acao: 'CRIOU' } }),
    );
    expect(linhas).toBe(0);
  });

  it('usuarioId null é aceito só quando o contexto de usuário está vazio', async () => {
    // Sem usuario no contexto: ator de sistema (usuarioId null) passa.
    await expect(
      tenant.run(A, (tx) =>
        auditoria.registrar(
          tx,
          { escritorioId: A, usuarioId: null },
          'REFRESH_REUSADO',
          'Sessao',
        ),
      ),
    ).resolves.toBeUndefined();

    // Com usuario no contexto: null e outro usuario sao barrados (WITH CHECK).
    await expect(
      tenant.run(
        A,
        (tx) =>
          auditoria.registrar(
            tx,
            { escritorioId: A, usuarioId: null },
            'SAIU',
            'Sessao',
          ),
        { usuarioId: UA },
      ),
    ).rejects.toThrow(/row-level security/);
    await expect(
      tenant.run(
        A,
        (tx) =>
          auditoria.registrar(
            tx,
            { escritorioId: A, usuarioId: UB },
            'SAIU',
            'Sessao',
          ),
        { usuarioId: UA },
      ),
    ).rejects.toThrow(/row-level security/);
  });

  it('escritório A não lê auditoria do B', async () => {
    await tenant.run(
      B,
      (tx) =>
        auditoria.registrar(
          tx,
          { escritorioId: B, usuarioId: UB },
          'LOGIN',
          'Usuario',
          UB,
        ),
      { usuarioId: UB },
    );
    const visto = await tenant.run(A, (tx) => tx.auditoria.findMany());
    expect(visto.length).toBeGreaterThan(0);
    expect(visto.every((l) => l.escritorioId === A)).toBe(true);
  });

  it('sem contexto, zero linhas', async () => {
    expect(await app.auditoria.findMany()).toEqual([]);
  });
});
