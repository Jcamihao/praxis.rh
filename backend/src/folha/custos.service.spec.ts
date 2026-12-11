import { NotFoundException } from '@nestjs/common';
import { CustosService } from './custos.service';
import type { Prisma } from '@prisma/client';

const ator = { escritorioId: 'escritorio', usuarioId: 'usuario' };

function ambiente(
  empresa: {
    regimeTributario: string | null;
    grauRisco: number | null;
    fap: number | null;
  } | null,
) {
  const auditoria = { registrar: jest.fn() };
  const tx = {
    empresaCliente: {
      findUnique: jest.fn((): Promise<unknown> =>
        Promise.resolve(
          empresa === null ? null : { id: 'empresa', ...empresa },
        ),
      ),
    },
    competenciaFolha: {
      findMany: jest.fn((): Promise<unknown> =>
        Promise.resolve([{ id: 'c1' }, { id: 'c2' }]),
      ),
    },
    folhaLinha: {
      findMany: jest.fn((): Promise<unknown> =>
        Promise.resolve([
          {
            baseInss: 600_000,
            baseIrrf: 500_000,
            baseFgts: 600_000,
            verbas: [
              { evento: 'PROVENTO', valor: 500_000 },
              { evento: 'DEDUCAO', valor: 50_000 },
            ],
          },
          {
            baseInss: 400_000,
            baseIrrf: 300_000,
            baseFgts: 400_000,
            verbas: [{ evento: 'PROVENTO', valor: 300_000 }],
          },
        ]),
      ),
    },
  };
  const service = new CustosService(auditoria);
  return {
    service,
    prisma: tx as unknown as Prisma.TransactionClient,
    auditoria,
  };
}

describe('custos por empresa', () => {
  it('empresa inexistente: 404', async () => {
    const { service, prisma } = ambiente(null);
    await expect(service.custos(prisma, ator, 'empresa', 2026)).rejects.toThrow(
      NotFoundException,
    );
  });

  it(' soma verbas e bases das folhas fechadas e aplica 8% FGTS, 20% CPP e RAT 3% FAP 1', async () => {
    const { service, prisma, auditoria } = ambiente({
      regimeTributario: 'OUTRO',
      grauRisco: 3,
      fap: 1,
    });
    const custo = (await service.custos(prisma, ator, 'empresa', 2026)) as {
      competenciasFechadas: number;
      totais: Record<string, number>;
      encargos: Record<string, number>;
    };
    expect(custo.competenciasFechadas).toBe(2);
    expect(custo.totais).toEqual({
      proventos: 800_000,
      deducoes: 50_000,
      liquido: 750_000,
      baseInss: 1_000_000,
      baseIrrf: 800_000,
      baseFgts: 1_000_000,
    });
    expect(custo.encargos).toEqual({
      simples: false,
      fgts8: 80_000,
      cpp20: 200_000,
      rat: 30_000,
      total: 310_000,
    });
    expect(auditoria.registrar).toHaveBeenCalledWith(
      expect.anything(),
      ator,
      'LEU',
      'CompetenciaFolha',
    );
  });

  it('Simples: CPP e RAT zeram, FGTS fica', async () => {
    const { service, prisma } = ambiente({
      regimeTributario: 'SIMPLES',
      grauRisco: 4,
      fap: 1.2,
    });
    const custo = (await service.custos(prisma, ator, 'empresa', 2026)) as {
      encargos: Record<string, number>;
    };
    expect(custo.encargos).toEqual({
      simples: true,
      fgts8: 80_000,
      cpp20: 0,
      rat: 0,
      total: 80_000,
    });
  });

  it('perfil contábil vazio usa grau 3 e FAP 1,0', async () => {
    const { service, prisma } = ambiente({
      regimeTributario: null,
      grauRisco: null,
      fap: null,
    });
    const custo = (await service.custos(prisma, ator, 'empresa', 2026)) as {
      encargos: Record<string, number>;
    };
    expect(custo.encargos.rat).toBe(30_000);
    expect(custo.encargos.cpp20).toBe(200_000);
  });

  it('FAP maior escala o RAT', async () => {
    const { service, prisma } = ambiente({
      regimeTributario: 'OUTRO',
      grauRisco: 2,
      fap: 1.5,
    });
    const custo = (await service.custos(prisma, ator, 'empresa', 2026)) as {
      encargos: Record<string, number>;
    };
    expect(custo.encargos.rat).toBe(30_000);
  });
});
