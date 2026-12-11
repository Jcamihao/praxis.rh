import { prisma } from './auth-fixtures';

// Saude ocupacional (design fase 2). Task 2: TabelaPeriodicidade e dado de sistema global —
// seed imutavel para o app (SELECT only) e a unica fonte da periodicidade do periodico NR-7.

describe('TabelaPeriodicidade (seed NR-7, SELECT only)', () => {
  it('tem exatamente as duas linhas do seed', async () => {
    const linhas = await prisma.$queryRawUnsafe<
      Array<{ codigo: string; descricao: string; mesesValidade: number }>
    >(
      'SELECT codigo, descricao, "mesesValidade" FROM "TabelaPeriodicidade" ORDER BY codigo',
    );
    expect(linhas).toEqual([
      {
        codigo: 'PERIODICO_EXPOSTO',
        descricao: 'Periodico NR-7: 1 ano com exposicao classificada',
        mesesValidade: 12,
      },
      {
        codigo: 'PERIODICO_PADRAO',
        descricao: 'Periodico NR-7: 2 anos',
        mesesValidade: 24,
      },
    ]);
  });

  it('app nao insere na tabela de sistema', async () => {
    await expect(
      prisma.$queryRawUnsafe(
        `INSERT INTO "TabelaPeriodicidade" ("codigo", "descricao", "mesesValidade") VALUES ('PERIODICO_PADRAO', 'x', 1)`,
      ),
    ).rejects.toThrow(/permission denied/i);
  });

  it('app nao atualiza a tabela de sistema', async () => {
    await expect(
      prisma.$queryRawUnsafe(
        `UPDATE "TabelaPeriodicidade" SET "mesesValidade" = 1 WHERE "codigo" = 'PERIODICO_PADRAO'`,
      ),
    ).rejects.toThrow(/permission denied/i);
  });

  it('app nao apaga da tabela de sistema', async () => {
    await expect(
      prisma.$queryRawUnsafe(
        `DELETE FROM "TabelaPeriodicidade" WHERE "codigo" = 'PERIODICO_EXPOSTO'`,
      ),
    ).rejects.toThrow(/permission denied/i);
  });
});
