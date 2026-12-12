import { randomUUID } from 'node:crypto';
import { apagarEscritorios } from './acesso-owner';
import { criarEscritorio, prisma, tenant } from './auth-fixtures';

// Tabela de prazos do afastamento como dado (plano DP fase 1, task 2): o papel app le as 5
// linhas do MOS e nao escreve nelas — INSERT e UPDATE morrem em permission denied. A tabela e
// global por decisao (sem escritorioId): quem altera e migration, nunca o app.
const sufixo = randomUUID().slice(0, 8);
let A: string;

beforeAll(async () => {
  A = await criarEscritorio(`DP-Prazos-${sufixo}`);
});

afterAll(async () => {
  await apagarEscritorios([A]);
  await prisma.$disconnect();
});

it('as 5 linhas do MOS existem com calc e janela conhecidos', async () => {
  const linhas = await prisma.tabelaPrazoAfastamento.findMany({
    orderBy: { codigo: 'asc' },
  });
  expect(linhas.map((l) => l.codigo)).toEqual([
    'CONCESSAO_ATE_15',
    'CONCESSAO_MAIOR_15',
    'FIM_AFASTAMENTO',
    'NOVA_DOENCA_NO_PRAZO',
    'SOMATORIO_60',
  ]);
  const janela = Object.fromEntries(
    linhas.map((l) => [l.codigo, l.janelaDias]),
  );
  expect(janela).toEqual({
    CONCESSAO_ATE_15: null,
    CONCESSAO_MAIOR_15: null,
    FIM_AFASTAMENTO: null,
    NOVA_DOENCA_NO_PRAZO: 60,
    SOMATORIO_60: 60,
  });
  for (const linha of linhas)
    expect(linha.descricao.length).toBeGreaterThan(10);
});

it('papel app nao escreve na tabela de sistema nem sob contexto de tenant', async () => {
  await expect(
    tenant.run(A, (tx) =>
      tx.tabelaPrazoAfastamento.update({
        where: { codigo: 'FIM_AFASTAMENTO' },
        data: { calc: 'PRIMEIRO_DIA_DO_EVENTO' },
      }),
    ),
  ).rejects.toThrow(/permission denied/);
  await expect(
    tenant.run(A, (tx) =>
      tx.tabelaPrazoAfastamento.create({
        data: {
          codigo: 'CONCESSAO_MAIOR_15',
          descricao: 'x',
          calc: 'DIA_15_MES_SEGUINTE',
        },
      }),
    ),
  ).rejects.toThrow(/permission denied/);
});
