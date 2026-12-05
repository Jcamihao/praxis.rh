import { randomUUID } from 'node:crypto';
import { apagarEscritorios } from './acesso-owner';
import { criarEscritorio, criarUsuario, prisma, tenant } from './auth-fixtures';

// RLS, CHECK e FK das colunas de pedido da tabela Ausencia (migration 20261208100000_pedido_ausencia), como praxis_rh_app.
const sufixo = randomUUID().slice(0, 8);
let A: string;
let B: string;
let usuarioA: string;
let usuarioB: string;
let vinculoA: string;
let pedidoA: string;

async function vinculoDe(
  escritorioId: string,
  usuarioId: string,
): Promise<string> {
  const id = randomUUID();
  const pessoaId = randomUUID();
  const empresaId = randomUUID();
  await tenant.run(
    escritorioId,
    async (tx) => {
      await tx.empresaCliente.create({
        data: {
          id: empresaId,
          escritorioId,
          nome: 'RLS',
          cnpj: '11222333000181',
        },
      });
      await tx.pessoa.create({
        data: { id: pessoaId, escritorioId, nome: 'RLS' },
      });
      await tx.vinculo.create({
        data: {
          id,
          escritorioId,
          pessoaId,
          empresaClienteId: empresaId,
          cargo: 'Analista',
          dataAdmissao: new Date('2024-01-15T00:00:00Z'),
          criadoPorId: usuarioId,
        },
      });
    },
    { usuarioId },
  );
  return id;
}

const pedidoBase = (
  escritorioId: string,
  vinculoId: string,
  usuarioId: string,
) => ({
  id: randomUUID(),
  escritorioId,
  vinculoId,
  tipo: 'ATESTADO',
  inicio: new Date('2030-01-10T00:00:00Z'),
  fim: new Date('2030-01-10T00:00:00Z'),
  situacao: 'PEDIDA',
  origem: 'PEDIDO',
  criadoPorId: usuarioId,
});

beforeAll(async () => {
  A = await criarEscritorio(`PRA-${sufixo}`);
  B = await criarEscritorio(`PRB-${sufixo}`);
  usuarioA = (
    await criarUsuario(A, { nome: 'UA', email: `pra-${sufixo}@teste.local` })
  ).id;
  usuarioB = (
    await criarUsuario(B, { nome: 'UB', email: `prb-${sufixo}@teste.local` })
  ).id;
  vinculoA = await vinculoDe(A, usuarioA);
  await vinculoDe(B, usuarioB);
  pedidoA = randomUUID();
  await tenant.run(A, (tx) =>
    tx.ausencia.create({
      data: { ...pedidoBase(A, vinculoA, usuarioA), id: pedidoA },
    }),
  );
});

afterAll(async () => {
  await apagarEscritorios([A, B]);
  await prisma.$disconnect();
});

describe('catalogo das colunas de pedido', () => {
  it('colunas novas existem na tabela Ausencia', async () => {
    const colunas = await prisma.$queryRaw<{ column_name: string }[]>`
      SELECT column_name FROM information_schema.columns WHERE table_name = 'Ausencia'`;
    const nomes = colunas.map((c) => c.column_name);
    for (const c of ['origem', 'decididoPorId', 'decididoEm', 'motivoRecusa']) {
      expect(nomes).toContain(c);
    }
  });
});

describe('CHECK das colunas de pedido', () => {
  it('situacao fora da lista (ex.: ACEITA) e recusada', async () => {
    await expect(
      tenant.run(A, (tx) =>
        tx.ausencia.create({
          data: {
            ...pedidoBase(A, vinculoA, usuarioA),
            id: randomUUID(),
            situacao: 'ACEITA',
          },
        }),
      ),
    ).rejects.toThrow();
  });

  it('origem fora da lista (ex.: OUTRA) e recusada', async () => {
    await expect(
      tenant.run(A, (tx) =>
        tx.ausencia.create({
          data: {
            ...pedidoBase(A, vinculoA, usuarioA),
            id: randomUUID(),
            situacao: 'REGISTRADA',
            origem: 'OUTRA',
          },
        }),
      ),
    ).rejects.toThrow();
  });

  it('PEDIDA com origem DIRETA e recusada (pedido so existe com origem PEDIDO)', async () => {
    await expect(
      tenant.run(A, (tx) =>
        tx.ausencia.create({
          data: {
            ...pedidoBase(A, vinculoA, usuarioA),
            id: randomUUID(),
            origem: 'DIRETA',
          },
        }),
      ),
    ).rejects.toThrow();
  });

  it('decididoPorId sem decididoEm e recusado (decisao completa ou ausente)', async () => {
    await expect(
      tenant.run(A, (tx) =>
        tx.ausencia.updateMany({
          where: { id: pedidoA },
          data: { decididoPorId: usuarioA },
        }),
      ),
    ).rejects.toThrow();
  });

  it('RECUSADA com origem PEDIDO e aceita; PEDIDA de origem PEDIDO aceita', async () => {
    const id = randomUUID();
    await tenant.run(A, (tx) =>
      tx.ausencia.create({
        data: {
          ...pedidoBase(A, vinculoA, usuarioA),
          id,
          situacao: 'RECUSADA',
        },
      }),
    );
    const linha = await tenant.run(A, (tx) =>
      tx.ausencia.findUnique({ where: { id } }),
    );
    expect(linha?.situacao).toBe('RECUSADA');
  });
});

describe('FK composta da decisao', () => {
  it('decididoPorId de usuario de outro escritorio e recusado', async () => {
    await expect(
      tenant.run(A, (tx) =>
        tx.ausencia.updateMany({
          where: { id: pedidoA },
          data: { decididoPorId: usuarioB, decididoEm: new Date() },
        }),
      ),
    ).rejects.toThrow();
  });

  it('decididoPorId do proprio escritorio e aceito', async () => {
    const { count } = await tenant.run(A, (tx) =>
      tx.ausencia.updateMany({
        where: { id: pedidoA },
        data: {
          decididoPorId: usuarioA,
          decididoEm: new Date('2026-06-01T12:00:00Z'),
        },
      }),
    );
    expect(count).toBe(1);
  });
});

describe('isolamento por escritorio nas colunas novas', () => {
  it('B nao altera motivoRecusa de pedido de A (RLS esconde a linha: 0 linhas)', async () => {
    const { count } = await tenant.run(B, (tx) =>
      tx.ausencia.updateMany({
        where: { id: pedidoA },
        data: { motivoRecusa: 'v1.nao-deveria-gravar' },
      }),
    );
    expect(count).toBe(0);
  });

  it('UPDATE de origem e negado ao runtime (a origem nunca muda depois do INSERT)', async () => {
    await expect(
      tenant.run(A, (tx) =>
        tx.ausencia.updateMany({
          where: { id: pedidoA },
          data: { origem: 'DIRETA' },
        }),
      ),
    ).rejects.toThrow();
  });

  it('gravar pedido de B com vinculo de A: recusado pela FK composta', async () => {
    await expect(
      tenant.run(B, (tx) =>
        tx.ausencia.create({ data: { ...pedidoBase(B, vinculoA, usuarioB) } }),
      ),
    ).rejects.toThrow();
  });
});
