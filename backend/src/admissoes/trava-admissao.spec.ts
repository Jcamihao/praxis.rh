import { randomUUID } from 'node:crypto';
import { NotFoundException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { travarAdmissao } from './trava-admissao';

const escritorioId = randomUUID();
const admissaoId = randomUUID();

function txCom(linhas: { status: string }[]) {
  const consultas: string[] = [];
  const tx = {
    $queryRaw: jest.fn((partes: TemplateStringsArray) => {
      consultas.push(partes.join('?'));
      return Promise.resolve(linhas);
    }),
  } as unknown as Prisma.TransactionClient;
  return { tx, consultas };
}

describe('travarAdmissao', () => {
  it('le o status sob FOR NO KEY UPDATE, filtrando por id e escritorio', async () => {
    const { tx, consultas } = txCom([{ status: 'EM_CONFERENCIA' }]);
    await expect(travarAdmissao(tx, escritorioId, admissaoId)).resolves.toBe(
      'EM_CONFERENCIA',
    );
    expect(consultas).toHaveLength(1);
    expect(consultas[0]).toContain('FOR NO KEY UPDATE');
    expect(consultas[0]).toContain('"escritorioId" = ?');
    expect(consultas[0]).not.toMatch(/FOR UPDATE/);
  });

  it('admissao inexistente ou de outro escritorio: 404', async () => {
    const { tx } = txCom([]);
    await expect(travarAdmissao(tx, escritorioId, admissaoId)).rejects.toThrow(
      NotFoundException,
    );
  });
});
