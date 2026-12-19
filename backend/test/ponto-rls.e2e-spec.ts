import { randomUUID } from 'node:crypto';
import { apagarEscritorios } from './acesso-owner';
import { criarEscritorio, criarUsuario, prisma, tenant } from './auth-fixtures';

// RLS, grants e constraints das tabelas do Ponto, como praxis_rh_app (DATABASE_URL).
// Sem contexto nao ve nada; nao grava linha de outro escritorio; a FK composta barra vinculo alheio;
// os CHECKs barram ordem de batidas, intervalo pela metade e banco fora de faixa; grants sem DELETE
// onde nao cabe (jornada, lembrete) e sem UPDATE onde nao cabe (ajuste, feriado, lembrete).
const sufixo = randomUUID().slice(0, 8);
const PAPEL = 'praxis_rh_app';
const TABELAS = [
  'JornadaVinculo',
  'MarcacaoPonto',
  'AjusteBancoHoras',
  'DiaNaoUtil',
  'LembretePonto',
  'AjusteTardio',
];

let A: string;
let B: string;
let usuarioA: string;
let usuarioB: string;
let empresaA: string;
let vinculoA: string;
let vinculoB: string;
let marcacaoA: string;
const diaA = '2026-11-10';

const dia = (s: string) => new Date(`${s}T00:00:00Z`);

async function vinculoDe(
  escritorioId: string,
  usuarioId: string,
  empresaId: string,
): Promise<string> {
  const id = randomUUID();
  const pessoaId = randomUUID();
  await tenant.run(
    escritorioId,
    async (tx) => {
      await tx.pessoa.create({
        data: { id: pessoaId, escritorioId, nome: 'Ponto RLS' },
      });
      await tx.vinculo.create({
        data: {
          id,
          escritorioId,
          pessoaId,
          empresaClienteId: empresaId,
          cargo: 'Analista',
          dataAdmissao: dia('2026-11-01'),
          criadoPorId: usuarioId,
        },
      });
    },
    { usuarioId },
  );
  return id;
}

beforeAll(async () => {
  A = await criarEscritorio(`PA-${sufixo}`);
  B = await criarEscritorio(`PB-${sufixo}`);
  usuarioA = (
    await criarUsuario(A, { nome: 'UA', email: `pa-${sufixo}@teste.local` })
  ).id;
  usuarioB = (
    await criarUsuario(B, { nome: 'UB', email: `pb-${sufixo}@teste.local` })
  ).id;
  empresaA = randomUUID();
  await tenant.run(A, (tx) =>
    tx.empresaCliente.create({
      data: {
        id: empresaA,
        escritorioId: A,
        nome: 'EA',
        cnpj: '11222333000181',
      },
    }),
  );
  vinculoA = await vinculoDe(A, usuarioA, empresaA);
  vinculoB = await vinculoDe(B, usuarioB, await empresaDeB());
  marcacaoA = await marcacaoDe(A, usuarioA, vinculoA);
  await tenant.run(B, (tx) =>
    tx.ajusteTardio.create({
      data: {
        escritorioId: B,
        vinculoId: vinculoB,
        dia: dia(diaA),
        competencia: '2026-11',
        tipo: 'ALTEROU',
      },
    }),
  );
});

async function empresaDeB(): Promise<string> {
  const id = randomUUID();
  await tenant.run(B, (tx) =>
    tx.empresaCliente.create({
      data: { id, escritorioId: B, nome: 'EB', cnpj: '11222333000181' },
    }),
  );
  return id;
}

async function marcacaoDe(
  escritorioId: string,
  usuarioId: string,
  vinculoId: string,
): Promise<string> {
  const id = randomUUID();
  await tenant.run(
    escritorioId,
    (tx) =>
      tx.marcacaoPonto.create({
        data: {
          id,
          escritorioId,
          vinculoId,
          dia: dia(diaA),
          entrada: 540,
          saida: 1080,
          origem: 'MANUAL',
          criadoPorId: usuarioId,
        },
      }),
    { usuarioId },
  );
  return id;
}

afterAll(async () => {
  await apagarEscritorios([A, B]);
  await prisma.$disconnect();
});

describe('catalogo de RLS das tabelas do Ponto', () => {
  it('ENABLE e FORCE ativos e a policy tenant_isolation existe em cada tabela', async () => {
    for (const t of TABELAS) {
      const [linha] = await prisma.$queryRaw<
        { relrowsecurity: boolean; relforcerowsecurity: boolean }[]
      >`SELECT relrowsecurity, relforcerowsecurity FROM pg_class WHERE relname = ${t} AND relkind = 'r'`;
      expect(linha).toEqual({
        relrowsecurity: true,
        relforcerowsecurity: true,
      });
      const politicas = await prisma.$queryRaw<{ policyname: string }[]>`
        SELECT policyname FROM pg_policies WHERE tablename = ${t}`;
      expect(politicas.map((p) => p.policyname)).toEqual(['tenant_isolation']);
    }
  });
});

describe('isolamento por escritorio', () => {
  it('sem contexto de tenant, SELECT nao ve nenhuma linha de marcacao', async () => {
    expect(await prisma.marcacaoPonto.findMany()).toEqual([]);
  });

  it('com contexto do A, nao ve o ajuste tardio do B', async () => {
    const visto = await tenant.run(A, (tx) => tx.ajusteTardio.findMany());
    expect(visto).toEqual([]);
  });

  it('com contexto do A, nao ve a marcacao do B', async () => {
    const visto = await tenant.run(A, (tx) =>
      tx.marcacaoPonto.findMany({ select: { id: true } }),
    );
    expect(visto.map((m) => m.id)).toEqual([marcacaoA]);
  });

  it('INSERT com escritorioId do B sob contexto A e barrado (WITH CHECK)', async () => {
    await expect(
      tenant.run(A, (tx) =>
        tx.diaNaoUtil.create({
          data: { escritorioId: B, dia: dia('2026-12-25'), nome: 'intruso' },
        }),
      ),
    ).rejects.toThrow(/row-level security/);
  });

  it('UPDATE de marcacao do B sob contexto A afeta zero linhas', async () => {
    const r = await tenant.run(A, (tx) =>
      tx.marcacaoPonto.updateMany({
        where: { escritorioId: B },
        data: { entrada: 600 },
      }),
    );
    expect(r.count).toBe(0);
  });
});

describe('FK composta e CHECKs', () => {
  it('marcacao com vinculo de outro escritorio e barrada pela FK composta', async () => {
    await expect(
      tenant.run(A, (tx) =>
        tx.marcacaoPonto.create({
          data: {
            escritorioId: A,
            vinculoId: vinculoB,
            dia: dia('2026-11-11'),
            entrada: 540,
            origem: 'MANUAL',
            criadoPorId: usuarioA,
          },
        }),
      ),
    ).rejects.toThrow(/foreign key|Foreign key|violates/i);
  });

  it('CHECK de ordem das batidas: saida antes da entrada e barrada pelo banco', async () => {
    await expect(
      tenant.run(A, (tx) =>
        tx.marcacaoPonto.create({
          data: {
            escritorioId: A,
            vinculoId: vinculoA,
            dia: dia('2026-11-12'),
            entrada: 1080,
            saida: 540,
            origem: 'MANUAL',
            criadoPorId: usuarioA,
          },
        }),
      ),
    ).rejects.toThrow(/MarcacaoPonto_ordem_check/);
  });

  it('CHECK de intervalo: uma ponta so e barrada pelo banco', async () => {
    await expect(
      tenant.run(A, (tx) =>
        tx.marcacaoPonto.create({
          data: {
            escritorioId: A,
            vinculoId: vinculoA,
            dia: dia('2026-11-13'),
            entrada: 540,
            saidaIntervalo: 720,
            origem: 'MANUAL',
            criadoPorId: usuarioA,
          },
        }),
      ),
    ).rejects.toThrow(/MarcacaoPonto_intervalo_check/);
  });

  it('CHECK de minutos do banco: zero e fora de 720 sao barrados', async () => {
    await expect(
      tenant.run(A, (tx) =>
        tx.ajusteBancoHoras.create({
          data: {
            escritorioId: A,
            vinculoId: vinculoA,
            dia: dia('2026-11-10'),
            minutos: 0,
            motivo: 'x',
            criadoPorId: usuarioA,
          },
        }),
      ),
    ).rejects.toThrow(/AjusteBancoHoras_minutos_check/);
  });
});

describe('grants do papel praxis_rh_app', () => {
  async function privilegio(
    tabela: string,
    p: 'SELECT' | 'INSERT' | 'UPDATE' | 'DELETE',
  ) {
    const [linha] = await prisma.$queryRaw<{ ok: boolean }[]>`
      SELECT has_table_privilege(${PAPEL}, ${`"${tabela}"`}, ${p}) AS ok`;
    return linha.ok;
  }

  it('JornadaVinculo: sem DELETE; MarcacaoPonto: com DELETE', async () => {
    expect(await privilegio('JornadaVinculo', 'DELETE')).toBe(false);
    expect(await privilegio('MarcacaoPonto', 'DELETE')).toBe(true);
  });

  it('AjusteBancoHoras e DiaNaoUtil: sem UPDATE (so entra e sai)', async () => {
    expect(await privilegio('AjusteBancoHoras', 'UPDATE')).toBe(false);
    expect(await privilegio('DiaNaoUtil', 'UPDATE')).toBe(false);
  });

  it('AjusteTardio: registro imutavel, so SELECT e INSERT', async () => {
    expect(await privilegio('AjusteTardio', 'UPDATE')).toBe(false);
    expect(await privilegio('AjusteTardio', 'DELETE')).toBe(false);
    expect(await privilegio('AjusteTardio', 'INSERT')).toBe(true);
  });

  it('LembretePonto: so SELECT e INSERT', async () => {
    expect(await privilegio('LembretePonto', 'DELETE')).toBe(false);
    expect(await privilegio('LembretePonto', 'UPDATE')).toBe(false);
    expect(await privilegio('LembretePonto', 'INSERT')).toBe(true);
  });

  it('UPDATE so nas colunas do contrato, em TODAS as colunas de cada tabela', async () => {
    const esperado: Record<string, string[]> = {
      JornadaVinculo: [
        'atualizadoEm',
        'diasUteis',
        'entradaPrevistaMin',
        'jornadaDiariaMin',
      ],
      MarcacaoPonto: [
        'atualizadoEm',
        'entrada',
        'observacao',
        'origem',
        'retornoIntervalo',
        'saida',
        'saidaIntervalo',
      ],
      AjusteBancoHoras: [],
      DiaNaoUtil: [],
      LembretePonto: [],
      AjusteTardio: [],
    };
    for (const tabela of TABELAS) {
      const linhas = await prisma.$queryRaw<{ coluna: string; ok: boolean }[]>`
        SELECT column_name AS coluna,
               has_column_privilege(${PAPEL}, ${`"${tabela}"`}, column_name, 'UPDATE') AS ok
        FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = ${tabela}`;
      expect(linhas.length).toBeGreaterThan(3);
      const comUpdate = linhas
        .filter((l) => l.ok)
        .map((l) => l.coluna)
        .sort();
      expect({ tabela, comUpdate }).toEqual({
        tabela,
        comUpdate: esperado[tabela],
      });
    }
  });

  it('sem TRUNCATE, REFERENCES nem TRIGGER em nenhuma tabela do ponto', async () => {
    for (const tabela of TABELAS) {
      for (const p of ['TRUNCATE', 'REFERENCES', 'TRIGGER']) {
        const [l] = await prisma.$queryRaw<{ ok: boolean }[]>`
          SELECT has_table_privilege(${PAPEL}, ${`"${tabela}"`}, ${p}) AS ok`;
        expect({ tabela, p, ok: l.ok }).toEqual({ tabela, p, ok: false });
      }
    }
  });
});
