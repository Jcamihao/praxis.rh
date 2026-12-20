import { randomUUID } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import { PrismaService } from '../src/prisma/prisma.service';
import { TenantPrismaService } from '../src/prisma/tenant-prisma.service';
import { apagarEscritorios, comoOwner } from './acesso-owner';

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
const DEZEMBRO = new Date('2026-12-01T00:00:00Z');
const JANEIRO = new Date('2027-01-01T00:00:00Z');
const VENCIMENTO = new Date('2026-12-10T00:00:00Z');

const A = randomUUID();
const B = randomUUID();
const assinaturaA = randomUUID();
const assinaturaB = randomUUID();
const faturaA = randomUUID();
const faturaAPagavel = randomUUID();
const faturaB = randomUUID();
const refGatewayB = `gw-${sufixo}-B`;

async function criarEscritorio(id: string) {
  await comoOwner(
    (tx) =>
      tx.escritorio.create({
        data: { id, nome: `cobr-${sufixo}-${id.slice(0, 4)}` },
      }),
    id,
  );
}

async function criarAssinatura(id: string, escritorioId: string) {
  await comoOwner(
    (tx) =>
      tx.assinatura.create({
        data: { id, escritorioId, plano: 'STARTER', situacao: 'ATIVA' },
      }),
    escritorioId,
  );
}

async function criarFatura(
  id: string,
  assinaturaId: string,
  escritorioId: string,
  competencia: Date,
  gatewayRef?: string,
) {
  await comoOwner(
    (tx) =>
      tx.fatura.create({
        data: {
          id,
          assinaturaId,
          escritorioId,
          competencia,
          valorCentavos: 9900,
          vencimentoEm: VENCIMENTO,
          gatewayRef,
        },
      }),
    escritorioId,
  );
}

async function eventoComContexto<T>(fn: (tx: any) => Promise<T>): Promise<T> {
  return app.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT set_config('app.contexto_pagamento', 'webhook', true)`;
    return fn(tx);
  });
}

const eventoExterno = (sufixoEvento: string) => `${sufixo}-${sufixoEvento}`;

beforeAll(async () => {
  await criarEscritorio(A);
  await criarEscritorio(B);
  await criarAssinatura(assinaturaA, A);
  await criarAssinatura(assinaturaB, B);
  await criarFatura(faturaA, assinaturaA, A, DEZEMBRO);
  await criarFatura(faturaAPagavel, assinaturaA, A, JANEIRO);
  await criarFatura(faturaB, assinaturaB, B, DEZEMBRO, refGatewayB);
});

afterAll(async () => {
  await comoOwner(async (tx) => {
    await tx.$queryRaw`SELECT set_config('app.contexto_pagamento', 'webhook', true)`;
    await tx.eventoPagamento.deleteMany({
      where: { eventoExternoId: { startsWith: sufixo } },
    });
  });
  for (const id of [A, B]) {
    await comoOwner(async (tx) => {
      await tx.fatura.deleteMany({ where: { escritorioId: id } });
      await tx.assinatura.deleteMany({ where: { escritorioId: id } });
    }, id);
  }
  await apagarEscritorios([A, B]);
  await app.$disconnect();
});

describe('cobranca: isolamento por escritorio (RLS FORCE)', () => {
  it('sem contexto de escritorio, Assinatura e Fatura devolvem zero linhas', async () => {
    expect(await app.assinatura.findMany()).toEqual([]);
    expect(await app.fatura.findMany()).toEqual([]);
  });

  it('cada escritorio so enxerga a propria assinatura e as proprias faturas', async () => {
    const visto = await tenant.run(A, async (tx) => ({
      assinaturas: await tx.assinatura.findMany(),
      faturas: await tx.fatura.findMany(),
    }));
    expect(visto.assinaturas.map((a) => a.id)).toEqual([assinaturaA]);
    expect(visto.faturas.map((f) => f.id).sort()).toEqual(
      [faturaA, faturaAPagavel].sort(),
    );
  });

  it('INSERT de Fatura com escritorioId do B sob contexto A e barrado', async () => {
    await expect(
      tenant.run(A, (tx) =>
        tx.fatura.createMany({
          data: [
            {
              assinaturaId: assinaturaB,
              escritorioId: B,
              competencia: new Date('2028-01-01T00:00:00Z'),
              valorCentavos: 100,
              vencimentoEm: VENCIMENTO,
            },
          ],
        }),
      ),
    ).rejects.toThrow(/row-level security|permission denied/);
  });

  it('UPDATE de Fatura do B sob contexto A afeta zero linhas', async () => {
    const r = await tenant.run(A, (tx) =>
      tx.fatura.updateMany({
        where: { id: faturaB },
        data: { situacao: 'VENCIDA' },
      }),
    );
    expect(r.count).toBe(0);
  });
});

describe('cobranca: o papel do app so muda o que a lista permite', () => {
  it('nao insere Assinatura nem Fatura', async () => {
    await expect(
      tenant.run(A, (tx) =>
        tx.assinatura.create({
          data: {
            escritorioId: A,
            plano: 'STARTER',
            situacao: 'ATIVA',
          },
        }),
      ),
    ).rejects.toThrow(/permission denied/);
  });

  it('nao altera coluna de Fatura fora de situacao e pagaEm', async () => {
    await expect(
      tenant.run(A, (tx) =>
        tx.fatura.update({
          where: { id: faturaA },
          data: { valorCentavos: 1 },
        }),
      ),
    ).rejects.toThrow(/permission denied/);
  });

  it('nao altera Assinatura nem apaga Fatura', async () => {
    await expect(
      tenant.run(A, (tx) =>
        tx.assinatura.update({
          where: { id: assinaturaA },
          data: { situacao: 'CANCELADA' },
        }),
      ),
    ).rejects.toThrow(/permission denied/);
    await expect(
      tenant.run(A, (tx) => tx.fatura.deleteMany({ where: { id: faturaA } })),
    ).rejects.toThrow(/permission denied/);
  });

  it('marca a propria fatura como PAGA com pagaEm, e PAGA sem pagaEm e barrado', async () => {
    const paga = await tenant.run(A, (tx) =>
      tx.fatura.update({
        where: { id: faturaAPagavel },
        data: { situacao: 'PAGA', pagaEm: new Date() },
      }),
    );
    expect(paga.situacao).toBe('PAGA');
    await expect(
      tenant.run(A, (tx) =>
        tx.fatura.update({
          where: { id: faturaA },
          data: { situacao: 'PAGA' },
        }),
      ),
    ).rejects.toThrow(/violates check constraint/);
  });
});

describe('cobranca: EventoPagamento so com o GUC do webhook ou job', () => {
  const idEvento = randomUUID();
  const externo = eventoExterno('evt-1');

  it('sem o GUC, o evento gravado nao aparece para o papel app', async () => {
    await eventoComContexto((tx) =>
      tx.eventoPagamento.create({
        data: {
          id: idEvento,
          eventoExternoId: externo,
          corpoHash: 'a'.repeat(64),
        },
      }),
    );
    const sem = await app.eventoPagamento.findMany({
      where: { eventoExternoId: externo },
    });
    expect(sem).toEqual([]);
  });

  it('com o GUC do webhook, o evento aparece', async () => {
    const com = await eventoComContexto((tx) =>
      tx.eventoPagamento.findMany({ where: { eventoExternoId: externo } }),
    );
    expect(com.map((e: { id: string }) => e.id)).toEqual([idEvento]);
  });

  it('eventoExternoId duplicado e rejeitado', async () => {
    await expect(
      eventoComContexto((tx) =>
        tx.eventoPagamento.create({
          data: {
            id: randomUUID(),
            eventoExternoId: externo,
            corpoHash: 'b'.repeat(64),
          },
        }),
      ),
    ).rejects.toThrow(/unique|P2002/i);
  });
});

describe('cobranca: FORCE RLS vale ate para o dono da tabela', () => {
  it('o dono sem contexto nao le Assinatura, Fatura nem EventoPagamento', async () => {
    const visto = await comoOwner(async (tx) => ({
      assinaturas: await tx.assinatura.findMany(),
      faturas: await tx.fatura.findMany(),
      eventos: await tx.eventoPagamento.findMany(),
    }));
    expect(visto).toEqual({ assinaturas: [], faturas: [], eventos: [] });
  });
});

describe('cobranca: webhook acha e baixa a Fatura por gatewayRef so com o GUC', () => {
  it('sem o GUC, a Fatura do B nao e achada por gatewayRef', async () => {
    expect(
      await app.fatura.findMany({ where: { gatewayRef: refGatewayB } }),
    ).toEqual([]);
  });

  it('GUC com valor estranho nao abre nada', async () => {
    const visto = await app.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT set_config('app.contexto_pagamento', 'qualquer', true)`;
      return tx.fatura.findMany({ where: { gatewayRef: refGatewayB } });
    });
    expect(visto).toEqual([]);
  });

  it('com o GUC, acha por gatewayRef sem escritorio, mas continua sem ler Assinatura', async () => {
    const visto = await eventoComContexto(async (tx) => ({
      fatura: await tx.fatura.findUnique({
        where: { gatewayRef: refGatewayB },
      }),
      assinaturas: await tx.assinatura.findMany(),
    }));
    expect(visto.fatura?.id).toBe(faturaB);
    expect(visto.assinaturas).toEqual([]);
  });

  it('com o GUC, grava so situacao e pagaEm; outra coluna, DELETE e INSERT seguem barrados', async () => {
    const paga = await eventoComContexto((tx) =>
      tx.fatura.update({
        where: { gatewayRef: refGatewayB },
        data: { situacao: 'PAGA', pagaEm: new Date() },
      }),
    );
    expect(paga.situacao).toBe('PAGA');
    await expect(
      eventoComContexto((tx) =>
        tx.fatura.update({
          where: { id: faturaB },
          data: { valorCentavos: 1 },
        }),
      ),
    ).rejects.toThrow(/permission denied/);
    await expect(
      eventoComContexto((tx) =>
        tx.fatura.update({ where: { id: faturaB }, data: { escritorioId: A } }),
      ),
    ).rejects.toThrow(/permission denied/);
    await expect(
      eventoComContexto((tx) =>
        tx.fatura.deleteMany({ where: { id: faturaB } }),
      ),
    ).rejects.toThrow(/permission denied/);
  });

  it('o GUC nao deixa o app inserir Fatura nem Assinatura', async () => {
    await expect(
      eventoComContexto((tx) =>
        tx.fatura.createMany({
          data: [
            {
              assinaturaId: assinaturaB,
              escritorioId: B,
              competencia: new Date('2028-02-01T00:00:00Z'),
              valorCentavos: 100,
              vencimentoEm: VENCIMENTO,
            },
          ],
        }),
      ),
    ).rejects.toThrow(/permission denied/);
  });
});

describe('cobranca: privilegios por coluna do papel app (catalogo)', () => {
  it('has_column_privilege confere a lista fechada', async () => {
    const [r] = await app.$queryRaw<{ ok: boolean }[]>`
      SELECT (
        has_column_privilege(current_user, '"Fatura"', 'situacao', 'UPDATE')
        AND has_column_privilege(current_user, '"Fatura"', 'pagaEm', 'UPDATE')
        AND NOT has_column_privilege(current_user, '"Fatura"', 'valorCentavos', 'UPDATE')
        AND NOT has_column_privilege(current_user, '"Fatura"', 'escritorioId', 'UPDATE')
        AND NOT has_column_privilege(current_user, '"Fatura"', 'gatewayRef', 'UPDATE')
        AND NOT has_table_privilege(current_user, '"Fatura"', 'INSERT')
        AND NOT has_table_privilege(current_user, '"Fatura"', 'DELETE')
        AND NOT has_table_privilege(current_user, '"Assinatura"', 'UPDATE')
        AND has_column_privilege(current_user, '"EventoPagamento"', 'processadoEm', 'UPDATE')
        AND NOT has_column_privilege(current_user, '"EventoPagamento"', 'corpoHash', 'UPDATE')
        AND NOT has_table_privilege(current_user, '"EventoPagamento"', 'DELETE')
      ) AS ok`;
    expect(r.ok).toBe(true);
  });
});

describe('cobranca: restricoes do banco que o app nao pode contornar', () => {
  it('FK composta barra Fatura do escritorio A ligada a assinatura do B', async () => {
    await expect(
      comoOwner(
        (tx) =>
          tx.fatura.create({
            data: {
              assinaturaId: assinaturaB,
              escritorioId: A,
              competencia: new Date('2029-03-01T00:00:00Z'),
              valorCentavos: 100,
              vencimentoEm: VENCIMENTO,
            },
          }),
        A,
      ),
    ).rejects.toThrow(/foreign key/i);
  });

  it('gatewayRef repetido e rejeitado', async () => {
    await expect(
      comoOwner(
        (tx) =>
          tx.fatura.create({
            data: {
              assinaturaId: assinaturaA,
              escritorioId: A,
              competencia: new Date('2029-04-01T00:00:00Z'),
              valorCentavos: 100,
              vencimentoEm: VENCIMENTO,
              gatewayRef: refGatewayB,
            },
          }),
        A,
      ),
    ).rejects.toThrow(/unique/i);
  });
});

describe('cobranca: CHECKs do banco', () => {
  it('valor zero da fatura e rejeitado', async () => {
    await expect(
      comoOwner(
        (tx) =>
          tx.fatura.create({
            data: {
              assinaturaId: assinaturaA,
              escritorioId: A,
              competencia: new Date('2029-01-01T00:00:00Z'),
              valorCentavos: 0,
              vencimentoEm: VENCIMENTO,
            },
          }),
        A,
      ),
    ).rejects.toThrow(/violates check constraint/);
  });

  it('situacao invalida da fatura e da assinatura e rejeitada', async () => {
    await expect(
      comoOwner(
        (tx) =>
          tx.fatura.create({
            data: {
              assinaturaId: assinaturaA,
              escritorioId: A,
              competencia: new Date('2029-02-01T00:00:00Z'),
              valorCentavos: 100,
              vencimentoEm: VENCIMENTO,
              situacao: 'XPTO',
            },
          }),
        A,
      ),
    ).rejects.toThrow(/violates check constraint/);
    await expect(
      comoOwner(
        (tx) =>
          tx.assinatura.create({
            data: { escritorioId: B, plano: 'STARTER', situacao: 'XPTO' },
          }),
        B,
      ),
    ).rejects.toThrow(/violates check constraint/);
  });

  it('uma assinatura por escritorio e uma fatura por competencia', async () => {
    await expect(
      comoOwner(
        (tx) =>
          tx.assinatura.create({
            data: { escritorioId: A, plano: 'STARTER', situacao: 'ATIVA' },
          }),
        A,
      ),
    ).rejects.toThrow(/unique/i);
    await expect(
      comoOwner(
        (tx) =>
          tx.fatura.create({
            data: {
              assinaturaId: assinaturaA,
              escritorioId: A,
              competencia: DEZEMBRO,
              valorCentavos: 100,
              vencimentoEm: VENCIMENTO,
            },
          }),
        A,
      ),
    ).rejects.toThrow(/unique/i);
  });
});
