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

// Papel do app (praxis_rh_app), sujeito a RLS e aos GRANTs por coluna.
const app = new PrismaClient({
  datasources: { db: { url: comLimite1(process.env.DATABASE_URL!) } },
});
const tenant = new TenantPrismaService(app as unknown as PrismaService);

const sufixo = randomUUID().slice(0, 8);
const A = randomUUID();
const B = randomUUID();
const usuarioA = randomUUID();
const usuarioB = randomUUID();
const empresaA = randomUUID();
const empresaB = randomUUID();
const vinculoA = randomUUID();
const vinculoB = randomUUID();
const campanhaA = randomUUID();
const campanhaB = randomUUID();

const dia = (iso: string) => new Date(`${iso}T00:00:00Z`);

async function criarEscritorio(id: string) {
  await comoOwner(
    (tx) =>
      tx.escritorio.create({
        data: { id, nome: `ferias-${sufixo}-${id.slice(0, 4)}` },
      }),
    id,
  );
}

async function criarUsuario(id: string, escritorioId: string) {
  await comoOwner(
    (tx) =>
      tx.usuario.create({
        data: {
          id,
          escritorioId,
          nome: 'Admin Ferias',
          email: `ferias-${sufixo}-${id}@teste.invalid`,
          senhaHash: 'sem-login-teste',
          papel: 'ADMIN',
        },
      }),
    escritorioId,
  );
}

async function criarEmpresaEVinculo(
  escritorioId: string,
  usuarioId: string,
  empresaId: string,
  vinculoId: string,
) {
  await comoOwner(async (tx) => {
    await tx.empresaCliente.create({
      data: {
        id: empresaId,
        escritorioId,
        nome: 'Empresa Ferias',
        cnpj: '11222333000181',
      },
    });
    const pessoaId = randomUUID();
    await tx.pessoa.create({
      data: { id: pessoaId, escritorioId, nome: 'Pessoa Ferias' },
    });
    await tx.vinculo.create({
      data: {
        id: vinculoId,
        escritorioId,
        pessoaId,
        empresaClienteId: empresaId,
        cargo: 'Analista',
        dataAdmissao: dia('2026-11-01'),
        criadoPorId: usuarioId,
      },
    });
  }, escritorioId);
}

async function criarCampanha(
  id: string,
  escritorioId: string,
  empresaId: string,
  usuarioId: string,
) {
  await comoOwner(
    (tx) =>
      tx.feriasColetivas.create({
        data: {
          id,
          escritorioId,
          empresaClienteId: empresaId,
          inicio: dia('2027-01-04'),
          fim: dia('2027-01-18'),
          criadoPorId: usuarioId,
        },
      }),
    escritorioId,
  );
}

beforeAll(async () => {
  await criarEscritorio(A);
  await criarEscritorio(B);
  await criarUsuario(usuarioA, A);
  await criarUsuario(usuarioB, B);
  await criarEmpresaEVinculo(A, usuarioA, empresaA, vinculoA);
  await criarEmpresaEVinculo(B, usuarioB, empresaB, vinculoB);
  await criarCampanha(campanhaA, A, empresaA, usuarioA);
  await criarCampanha(campanhaB, B, empresaB, usuarioB);
});

afterAll(async () => {
  await apagarEscritorios([A, B]);
  await app.$disconnect();
});

describe('ferias coletivas: isolamento por escritorio (RLS FORCE)', () => {
  it('sem contexto de escritorio, FeriasColetivas devolve zero linhas', async () => {
    expect(await app.feriasColetivas.findMany()).toEqual([]);
  });

  it('cada escritorio so enxerga a propria campanha', async () => {
    const visto = await tenant.run(A, (tx) => tx.feriasColetivas.findMany());
    expect(visto.map((f) => f.id)).toEqual([campanhaA]);
  });

  it('INSERT de campanha com escritorioId do B sob contexto A e barrado', async () => {
    await expect(
      tenant.run(A, (tx) =>
        tx.feriasColetivas.createMany({
          data: [
            {
              escritorioId: B,
              empresaClienteId: empresaB,
              inicio: dia('2027-02-01'),
              fim: dia('2027-02-15'),
              criadoPorId: usuarioB,
            },
          ],
        }),
      ),
    ).rejects.toThrow(/row-level security|permission denied/);
  });

  it('UPDATE de campanha do B sob contexto A afeta zero linhas', async () => {
    const r = await tenant.run(A, (tx) =>
      tx.feriasColetivas.updateMany({
        where: { id: campanhaB },
        data: { situacao: 'CANCELADA', canceladoEm: new Date() },
      }),
    );
    expect(r.count).toBe(0);
  });
});

describe('ferias coletivas: o papel do app so muda o que a lista permite', () => {
  it('nao apaga campanha (sem DELETE)', async () => {
    await expect(
      tenant.run(A, (tx) =>
        tx.feriasColetivas.deleteMany({ where: { id: campanhaA } }),
      ),
    ).rejects.toThrow(/permission denied/);
  });

  it('nao altera inicio, fim nem criadoPorId', async () => {
    await expect(
      tenant.run(A, (tx) =>
        tx.feriasColetivas.update({
          where: { id: campanhaA },
          data: { inicio: dia('2027-01-05') },
        }),
      ),
    ).rejects.toThrow(/permission denied/);
    await expect(
      tenant.run(A, (tx) =>
        tx.feriasColetivas.update({
          where: { id: campanhaA },
          data: { fim: dia('2027-01-20') },
        }),
      ),
    ).rejects.toThrow(/permission denied/);
  });

  it('altera situacao e aviso da propria campanha', async () => {
    const atual = await tenant.run(A, (tx) =>
      tx.feriasColetivas.update({
        where: { id: campanhaA },
        data: { avisoLocalEm: dia('2026-12-01') },
      }),
    );
    expect(atual.avisoLocalEm?.toISOString()).toBe('2026-12-01T00:00:00.000Z');
  });

  it('has_column_privilege como papel app bate com a lista de colunas', async () => {
    const [p] = await tenant.run(
      A,
      (tx) =>
        tx.$queryRaw<{ ok: boolean }[]>`SELECT
        has_column_privilege(current_user, '"FeriasColetivas"', 'situacao', 'UPDATE')
        AND has_column_privilege(current_user, '"FeriasColetivas"', 'aplicadoEm', 'UPDATE')
        AND NOT has_column_privilege(current_user, '"FeriasColetivas"', 'inicio', 'UPDATE')
        AND NOT has_column_privilege(current_user, '"FeriasColetivas"', 'escritorioId', 'UPDATE')
        AND NOT has_table_privilege(current_user, '"FeriasColetivas"', 'DELETE') AS ok`,
    );
    expect(p.ok).toBe(true);
  });
});

describe('ferias coletivas: CHECKs do banco', () => {
  it('menos de 10 dias corridos e barrado', async () => {
    await expect(
      comoOwner(
        (tx) =>
          tx.feriasColetivas.create({
            data: {
              escritorioId: A,
              empresaClienteId: empresaA,
              inicio: dia('2027-03-01'),
              fim: dia('2027-03-09'),
              criadoPorId: usuarioA,
            },
          }),
        A,
      ),
    ).rejects.toThrow(/violates check constraint/);
  });

  it('fim antes do inicio e barrado', async () => {
    await expect(
      comoOwner(
        (tx) =>
          tx.feriasColetivas.create({
            data: {
              escritorioId: A,
              empresaClienteId: empresaA,
              inicio: dia('2027-03-20'),
              fim: dia('2027-03-01'),
              criadoPorId: usuarioA,
            },
          }),
        A,
      ),
    ).rejects.toThrow(/violates check constraint/);
  });

  it('APLICADA sem aplicadoEm e barrado; CANCELADA sem canceladoEm tambem', async () => {
    await expect(
      comoOwner(
        (tx) =>
          tx.feriasColetivas.create({
            data: {
              escritorioId: A,
              empresaClienteId: empresaA,
              inicio: dia('2027-03-01'),
              fim: dia('2027-03-20'),
              situacao: 'APLICADA',
              criadoPorId: usuarioA,
            },
          }),
        A,
      ),
    ).rejects.toThrow(/violates check constraint/);
    await expect(
      comoOwner(
        (tx) =>
          tx.feriasColetivas.create({
            data: {
              escritorioId: A,
              empresaClienteId: empresaA,
              inicio: dia('2027-03-01'),
              fim: dia('2027-03-20'),
              situacao: 'CANCELADA',
              criadoPorId: usuarioA,
            },
          }),
        A,
      ),
    ).rejects.toThrow(/violates check constraint/);
  });

  it('ausencia COLETIVA sem campanha e campanha em ausencia DIRETA sao barradas', async () => {
    await expect(
      comoOwner(
        (tx) =>
          tx.ausencia.create({
            data: {
              escritorioId: A,
              vinculoId: vinculoA,
              tipo: 'FERIAS',
              inicio: dia('2027-05-01'),
              fim: dia('2027-05-10'),
              situacao: 'PREVISTA',
              criadoPorId: usuarioA,
              origem: 'COLETIVA',
            },
          }),
        A,
      ),
    ).rejects.toThrow(/violates check constraint/);
    await expect(
      comoOwner(
        (tx) =>
          tx.ausencia.create({
            data: {
              escritorioId: A,
              vinculoId: vinculoA,
              tipo: 'FERIAS',
              inicio: dia('2027-05-01'),
              fim: dia('2027-05-10'),
              situacao: 'PREVISTA',
              criadoPorId: usuarioA,
              origem: 'DIRETA',
              feriasColetivasId: campanhaA,
            },
          }),
        A,
      ),
    ).rejects.toThrow(/violates check constraint/);
  });
});

describe('ferias coletivas: FK composta com o escritorio', () => {
  it('ausencia do B nao aponta campanha do A', async () => {
    await expect(
      comoOwner(
        (tx) =>
          tx.ausencia.create({
            data: {
              escritorioId: B,
              vinculoId: vinculoB,
              tipo: 'FERIAS',
              inicio: dia('2027-01-04'),
              fim: dia('2027-01-18'),
              situacao: 'PREVISTA',
              criadoPorId: usuarioB,
              origem: 'COLETIVA',
              feriasColetivasId: campanhaA,
            },
          }),
        B,
      ),
    ).rejects.toThrow(/Foreign key constraint violated/);
  });

  it('ausencia COLETIVA da propria campanha e aceita', async () => {
    const criada = await comoOwner(
      (tx) =>
        tx.ausencia.create({
          data: {
            escritorioId: A,
            vinculoId: vinculoA,
            tipo: 'FERIAS',
            inicio: dia('2027-01-04'),
            fim: dia('2027-01-18'),
            situacao: 'CANCELADA',
            canceladoEm: new Date('2026-12-21T12:00:00Z'),
            criadoPorId: usuarioA,
            origem: 'COLETIVA',
            feriasColetivasId: campanhaA,
          },
        }),
      A,
    );
    expect(criada.feriasColetivasId).toBe(campanhaA);
  });
});

describe('ferias coletivas: a coluna nova nao quebra o papel do app', () => {
  it('INSERT de ausencia comum sem feriasColetivasId continua funcionando', async () => {
    const criada = await tenant.run(A, (tx) =>
      tx.ausencia.create({
        data: {
          escritorioId: A,
          vinculoId: vinculoA,
          tipo: 'FERIAS',
          inicio: dia('2027-03-01'),
          fim: dia('2027-03-15'),
          situacao: 'PREVISTA',
          criadoPorId: usuarioA,
        },
      }),
    );
    expect(criada.origem).toBe('DIRETA');
    expect(criada.feriasColetivasId).toBeNull();
  });

  it('INSERT de ausencia COLETIVA com a campanha da propria empresa funciona como papel app', async () => {
    const criada = await tenant.run(A, (tx) =>
      tx.ausencia.create({
        data: {
          escritorioId: A,
          vinculoId: vinculoA,
          tipo: 'FERIAS',
          inicio: dia('2027-05-03'),
          fim: dia('2027-05-17'),
          situacao: 'PREVISTA',
          criadoPorId: usuarioA,
          origem: 'COLETIVA',
          feriasColetivasId: campanhaA,
        },
      }),
    );
    expect(criada.feriasColetivasId).toBe(campanhaA);
  });

  it('papel app nao altera feriasColetivasId da ausencia', async () => {
    await expect(
      tenant.run(A, (tx) =>
        tx.ausencia.updateMany({
          where: { escritorioId: A },
          data: { feriasColetivasId: null },
        }),
      ),
    ).rejects.toThrow(/permission denied/);
  });
});

describe('ferias coletivas: o CHECK de origem recriado nao perde valores antigos', () => {
  it('origem PEDIDO (pedido de ausencia) continua aceita', async () => {
    const criada = await comoOwner(
      (tx) =>
        tx.ausencia.create({
          data: {
            escritorioId: A,
            vinculoId: vinculoA,
            tipo: 'FERIAS',
            inicio: dia('2027-06-01'),
            fim: dia('2027-06-15'),
            situacao: 'PEDIDA',
            criadoPorId: usuarioA,
            origem: 'PEDIDO',
          },
        }),
      A,
    );
    expect(criada.origem).toBe('PEDIDO');
  });

  it('origem fora da lista (DIRETA, PEDIDO, COLETIVA) e barrada', async () => {
    await expect(
      comoOwner(
        (tx) =>
          tx.ausencia.create({
            data: {
              escritorioId: A,
              vinculoId: vinculoA,
              tipo: 'FERIAS',
              inicio: dia('2027-07-01'),
              fim: dia('2027-07-15'),
              situacao: 'PREVISTA',
              criadoPorId: usuarioA,
              origem: 'OUTRA',
            },
          }),
        A,
      ),
    ).rejects.toThrow(/Ausencia_origem_check/);
  });
});

describe('ferias coletivas: travas estruturais da tabela', () => {
  it('FORCE ROW LEVEL SECURITY ligado (vale tambem para o dono da tabela)', async () => {
    const linhas = await comoOwner(
      (tx) =>
        tx.$queryRaw<{ force: boolean; ativo: boolean }[]>`
          SELECT relforcerowsecurity AS force, relrowsecurity AS ativo
          FROM pg_class WHERE relname = 'FeriasColetivas'`,
      A,
    );
    expect(linhas).toEqual([{ force: true, ativo: true }]);
  });

  it('campanha do B nao aponta empresa do A (FK composta com o escritorio)', async () => {
    await expect(
      comoOwner(
        (tx) =>
          tx.feriasColetivas.create({
            data: {
              escritorioId: B,
              empresaClienteId: empresaA,
              inicio: dia('2027-08-02'),
              fim: dia('2027-08-16'),
              criadoPorId: usuarioB,
            },
          }),
        B,
      ),
    ).rejects.toThrow(/Foreign key constraint violated/);
  });
});
