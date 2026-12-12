import {
  ConflictException,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { DecimoService } from './decimo.service';
import { accruedDecimo, parcelasDecimo } from './regras/decimo';
import type { TabelasResolvidas } from './regras/tabelas';

const ator = { escritorioId: 'escritorio', usuarioId: 'usuario' };
const HOJE = new Date('2026-12-10T12:00:00Z');

const TABELAS = {
  inss: {
    de: '2026-01-01',
    ate: '2026-12-31',
    teto: 800_000,
    faixas: [{ ate: null, aliquotaBps: 1_000, deducao: 0 }],
  },
  irrf: {
    de: '2026-01-01',
    ate: '2026-12-31',
    faixas: [{ ate: null, aliquotaBps: 2_000, deducao: 0 }],
    deducaoPorDependente: 20_000,
    descontoSimplificado: 40_000,
    redutor: null,
  },
  salarioMinimo: 162_100,
  salarioFamilia: { teto: 198_038, valor: 6_754 },
} as unknown as TabelasResolvidas;

const LINHA_MESTRE = {
  id: 'mestre',
  minutosMensais: 13_200,
  adicionalHe50Bps: 5_000,
  adicionalHe100Bps: 10_000,
  adicionalNoturnoBps: 2_000,
  horaNoturnaMinutos: 53,
  insalubridadeBps: null,
  periculosidadeBps: null,
  pencao: null,
  vtValorCentavos: null,
  beneficioValorCentavos: null,
  dependentes: [{ paraIrrf: true, paraSalarioFamilia: false }],
};

const VINCULO = {
  id: 'vinculo',
  empresaClienteId: 'empresa',
  dataAdmissao: new Date('2025-01-02T00:00:00Z'),
  dataDesligamento: null,
};

function ambiente(
  opcoes: {
    linhas?: { competencia: { mes: number }; verbas: { valor: number }[] }[];
    empresa?: { id: string } | null;
    vinculos?: object[];
    mestre?: object | null;
    salarioErro?: Error;
    primeira?: number;
    conflitoCreate?: boolean;
    parcelas?: object[];
  } = {},
) {
  const auditoria = { registrar: jest.fn() };
  const mestres = {
    salariosDaCompetencia: jest.fn(() =>
      opcoes.salarioErro
        ? Promise.reject(opcoes.salarioErro)
        : Promise.resolve([
            { desde: '2025-01-02', ate: null, valorCentavos: 500_000 },
          ]),
    ),
  };
  const tabelas = { resolver: jest.fn(() => Promise.resolve(TABELAS)) };
  const criptografia = { decifrar: jest.fn() };
  const tx = {
    $queryRaw: jest.fn().mockResolvedValue([VINCULO]),
    empresaCliente: {
      findUnique: jest.fn((): Promise<unknown> =>
        Promise.resolve(
          'empresa' in opcoes ? opcoes.empresa : { id: 'empresa' },
        ),
      ),
    },
    vinculo: {
      findMany: jest.fn((): Promise<unknown> =>
        Promise.resolve(opcoes.vinculos ?? [VINCULO]),
      ),
    },
    folhaLinha: {
      findMany: jest.fn((): Promise<unknown> =>
        Promise.resolve(opcoes.linhas ?? []),
      ),
    },
    mestreFolha: {
      findFirst: jest.fn((): Promise<unknown> =>
        Promise.resolve('mestre' in opcoes ? opcoes.mestre : LINHA_MESTRE),
      ),
    },
    eventoDecimoTerceiro: {
      findUnique: jest
        .fn()
        .mockResolvedValue(
          opcoes.primeira === undefined
            ? null
            : { valorParcela: opcoes.primeira },
        ),
      findMany: jest.fn((): Promise<unknown> =>
        Promise.resolve(opcoes.parcelas ?? []),
      ),
      create: jest.fn(
        ({ data }: { data: Record<string, unknown> }): Promise<unknown> => {
          if (opcoes.conflitoCreate) {
            return Promise.reject(
              new Prisma.PrismaClientKnownRequestError('dup', {
                code: 'P2002',
                clientVersion: 'x',
              }),
            );
          }
          return Promise.resolve({ id: 'evento', ...data });
        },
      ),
    },
  };
  const service = new DecimoService(
    auditoria,
    mestres as never,
    tabelas,
    criptografia as never,
    () => HOJE,
  );
  return {
    service,
    tx,
    prisma: tx as unknown as Prisma.TransactionClient,
    auditoria,
    mestres,
  };
}

const TRES_MESES = [
  { competencia: { mes: 1 }, verbas: [{ valor: 60_000 }] },
  { competencia: { mes: 2 }, verbas: [] },
  { competencia: { mes: 3 }, verbas: [{ valor: 30_000 }] },
];

const MESES_ESPERADOS = [
  { mes: 1, diasDeVinculo: 31, variaveisCentavos: 60_000 },
  { mes: 2, diasDeVinculo: 28, variaveisCentavos: 0 },
  { mes: 3, diasDeVinculo: 31, variaveisCentavos: 30_000 },
];

describe('progressao do 13o', () => {
  it('empresa de outro escritorio: 404', async () => {
    const { service, prisma } = ambiente({ empresa: null });
    await expect(
      service.progressao(prisma, ator, {
        empresaClienteId: 'empresa',
        ano: 2026,
      }),
    ).rejects.toThrow(NotFoundException);
  });

  it('vinculo sem linha fechada no ano fica fora da lista', async () => {
    const { service, prisma, auditoria } = ambiente({ linhas: [] });
    const lista = await service.progressao(prisma, ator, {
      empresaClienteId: 'empresa',
      ano: 2026,
    });
    expect(lista.itens).toEqual([]);
    expect(auditoria.registrar).toHaveBeenCalledWith(
      expect.anything(),
      ator,
      'LEU',
      'CompetenciaFolha',
    );
  });

  it('avos e valor vao das linhas fechadas e do salario vigente de hoje', async () => {
    const { service, prisma, mestres } = ambiente({ linhas: TRES_MESES });
    const lista = await service.progressao(prisma, ator, {
      empresaClienteId: 'empresa',
      ano: 2026,
    });
    const esperado = accruedDecimo({
      salarioCentavos: 500_000,
      meses: MESES_ESPERADOS,
    });
    expect(mestres.salariosDaCompetencia).toHaveBeenCalledWith(
      expect.anything(),
      'escritorio',
      'vinculo',
      { ano: 2026, mes: 12 },
    );
    expect(lista.itens).toEqual([
      {
        vinculoId: 'vinculo',
        avos: esperado.avos,
        valor: esperado.valor,
        pendencias: [],
        erro: null,
      },
    ]);
  });

  it('vinculo sem salario vigente aparece com erro, sem derrubar a lista', async () => {
    const { service, prisma } = ambiente({
      linhas: TRES_MESES,
      salarioErro: new UnprocessableEntityException(
        'vinculo sem salario na competencia',
      ),
    });
    const lista = await service.progressao(prisma, ator, {
      empresaClienteId: 'empresa',
      ano: 2026,
    });
    expect(lista.itens).toEqual([
      {
        vinculoId: 'vinculo',
        avos: 0,
        valor: 0,
        pendencias: [],
        erro: 'vinculo sem salario na competencia',
      },
    ]);
  });
});

describe('lancamento de parcela', () => {
  const dto = { vinculoId: 'vinculo', ano: 2026, parcela: 1 } as const;

  it('parcela 1: metade arredondada, zero de INSS e IRRF, audita CRIOU', async () => {
    const { service, prisma, tx, auditoria } = ambiente({ linhas: TRES_MESES });
    const recibo = await service.lancar(prisma, ator, dto);
    const apurado = accruedDecimo({
      salarioCentavos: 500_000,
      meses: MESES_ESPERADOS,
    });
    expect(recibo).toMatchObject({
      id: 'evento',
      ano: 2026,
      parcela: 1,
      avos: apurado.avos,
      valorBruto: apurado.valor,
      valorParcela: Math.ceil(apurado.valor / 2),
      inss: 0,
      irrf: 0,
    });
    expect(recibo.liquido).toBe(recibo.valorParcela);
    expect(tx.eventoDecimoTerceiro.create).toHaveBeenCalledTimes(1);
    expect(auditoria.registrar).toHaveBeenCalledWith(
      expect.anything(),
      ator,
      'CRIOU',
      'EventoDecimoTerceiro',
      'evento',
    );
  });

  it('parcela 2 usa a primeira persistida antes da mudança de salário e avos', async () => {
    const primeira = 20_000;
    const { service, prisma, tx } = ambiente({ linhas: TRES_MESES, primeira });
    const recibo = await service.lancar(prisma, ator, {
      ...dto,
      parcela: 2,
    });
    const apurado = accruedDecimo({
      salarioCentavos: 500_000,
      meses: MESES_ESPERADOS,
    });
    expect(tx.eventoDecimoTerceiro.findUnique).toHaveBeenCalledWith({
      where: {
        escritorioId_vinculoId_ano_parcela: {
          escritorioId: ator.escritorioId,
          vinculoId: dto.vinculoId,
          ano: dto.ano,
          parcela: 1,
        },
      },
      select: { valorParcela: true },
    });
    const parcelas = parcelasDecimo(apurado.valor, 1, TABELAS);
    expect(recibo).toMatchObject({
      parcela: 2,
      valorParcela: apurado.valor - primeira,
      inss: parcelas.inss,
      irrf: parcelas.irrf,
      liquido: apurado.valor - primeira - parcelas.inss - parcelas.irrf,
    });
  });

  it.each([
    [undefined, 'primeira parcela do decimo nao lancada'],
    [200_000, 'primeira parcela do decimo superior ao total apurado'],
  ])(
    'rejeita segunda fora do contrato, com primeira %s',
    async (primeira, motivo) => {
      const { service, prisma, tx } = ambiente({
        linhas: TRES_MESES,
        primeira,
      });
      await expect(
        service.lancar(prisma, ator, { ...dto, parcela: 2 }),
      ).rejects.toThrow(motivo);
      expect(tx.eventoDecimoTerceiro.create).not.toHaveBeenCalled();
    },
  );

  it('vinculo ou mestre ausente: 404 antes de qualquer escrita', async () => {
    const semVinculo = ambiente();
    semVinculo.tx.$queryRaw.mockResolvedValue([]);
    await expect(
      semVinculo.service.lancar(semVinculo.prisma, ator, dto),
    ).rejects.toThrow('vinculo nao encontrado');
    expect(semVinculo.tx.eventoDecimoTerceiro.create).not.toHaveBeenCalled();

    const semMestre = ambiente({ mestre: null });
    await expect(
      semMestre.service.lancar(semMestre.prisma, ator, dto),
    ).rejects.toThrow('mestre nao encontrado');
    expect(semMestre.tx.eventoDecimoTerceiro.create).not.toHaveBeenCalled();
  });

  it('parcela repetida (unique): 409 decimo ja lancado', async () => {
    const { service, prisma, auditoria } = ambiente({
      linhas: TRES_MESES,
      conflitoCreate: true,
    });
    await expect(service.lancar(prisma, ator, dto)).rejects.toThrow(
      ConflictException,
    );
    expect(auditoria.registrar).not.toHaveBeenCalled();
  });

  it('ano sem nenhuma linha fechada: 422 com a mensagem estavel da regra', async () => {
    const { service, prisma } = ambiente({ linhas: [] });
    await expect(service.lancar(prisma, ator, dto)).rejects.toThrow(
      'decimo sem vinculo no ano',
    );
  });
});

describe('parcelas lancadas no ano', () => {
  const consulta = { empresaClienteId: 'empresa', ano: 2026 };
  const recibo = {
    id: 'evento',
    vinculoId: 'vinculo',
    ano: 2026,
    parcela: 1,
    avos: 3,
    valorBruto: 1_250_000,
    valorParcela: 625_000,
    inss: 0,
    irrf: 0,
    liquido: 625_000,
  };

  it('devolve as parcelas do ano da empresa e audita LEU', async () => {
    const { service, prisma, tx, auditoria } = ambiente({
      parcelas: [recibo],
    });
    const lista = await service.parcelas(prisma, ator, consulta);
    expect(tx.eventoDecimoTerceiro.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          escritorioId: 'escritorio',
          empresaClienteId: 'empresa',
          ano: 2026,
        },
      }),
    );
    expect(lista).toEqual({
      empresaClienteId: 'empresa',
      ano: 2026,
      itens: [recibo],
    });
    expect(auditoria.registrar).toHaveBeenCalledWith(
      expect.anything(),
      ator,
      'LEU',
      'EventoDecimoTerceiro',
    );
  });

  it('empresa de outro escritorio: 404 sem ler parcelas', async () => {
    const { service, prisma, tx } = ambiente({
      empresa: null,
      parcelas: [recibo],
    });
    await expect(service.parcelas(prisma, ator, consulta)).rejects.toThrow(
      NotFoundException,
    );
    expect(tx.eventoDecimoTerceiro.findMany).not.toHaveBeenCalled();
  });
});
