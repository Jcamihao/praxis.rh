import { randomUUID } from 'node:crypto';
import { apagarEscritorios, comoOwner } from './acesso-owner';
import { criarEscritorio, criarUsuario, prisma, tenant } from './auth-fixtures';

// DP-12: a FK Afastamento -> Ausencia usa ON DELETE SET NULL. A forma sem lista de colunas
// zerava tambem "escritorioId" (NOT NULL, parte da FK composta) e quebrava o DELETE. Com a
// lista ("ausenciaOrigemId") so a origem vira NULL e o afastamento fica no mesmo escritorio.
let escritorioId: string;
let ausenciaId: string;
let afastamentoId: string;

beforeAll(async () => {
  escritorioId = await criarEscritorio('DP-FK');
  const usuarioId = (
    await criarUsuario(escritorioId, {
      nome: 'Adm FK',
      email: `dp-fk-${randomUUID()}@teste.com`,
      papel: 'ADMIN',
    })
  ).id;
  await tenant.run(
    escritorioId,
    async (tx) => {
      const empresa = await tx.empresaCliente.create({
        data: { escritorioId, nome: 'Empresa FK', cnpj: '11222333000247' },
      });
      const pessoa = await tx.pessoa.create({
        data: { escritorioId, nome: 'Trabalhador FK' },
      });
      const vinculo = await tx.vinculo.create({
        data: {
          escritorioId,
          empresaClienteId: empresa.id,
          pessoaId: pessoa.id,
          cargo: 'Auxiliar',
          dataAdmissao: new Date('2025-01-02T00:00:00Z'),
          criadoPorId: usuarioId,
        },
      });
      const ausencia = await tx.ausencia.create({
        data: {
          escritorioId,
          vinculoId: vinculo.id,
          tipo: 'ATESTADO',
          inicio: new Date('2026-03-02T00:00:00Z'),
          fim: new Date('2026-03-20T00:00:00Z'),
          situacao: 'REGISTRADA',
          criadoPorId: usuarioId,
        },
      });
      ausenciaId = ausencia.id;
      const afastamento = await tx.afastamento.create({
        data: {
          escritorioId,
          empresaClienteId: empresa.id,
          vinculoId: vinculo.id,
          ausenciaOrigemId: ausencia.id,
          especieCifrada: 'cifrado-de-teste',
          inicio: new Date('2026-03-02T00:00:00Z'),
          criadoPorId: usuarioId,
        },
      });
      afastamentoId = afastamento.id;
    },
    { usuarioId },
  );
});

afterAll(async () => {
  await apagarEscritorios([escritorioId]);
  await prisma.$disconnect();
});

describe('FK Afastamento.ausenciaOrigemId (DP-12)', () => {
  it('apagar a ausencia de origem zera so a origem e mantem o escritorio', async () => {
    await comoOwner(
      (tx) => tx.ausencia.delete({ where: { id: ausenciaId } }),
      escritorioId,
    );
    const afastamento = await tenant.run(escritorioId, (tx) =>
      tx.afastamento.findUnique({ where: { id: afastamentoId } }),
    );
    expect(afastamento).not.toBeNull();
    expect(afastamento?.escritorioId).toBe(escritorioId);
    expect(afastamento?.ausenciaOrigemId).toBeNull();
  });
});
