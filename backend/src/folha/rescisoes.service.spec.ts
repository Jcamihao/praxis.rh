import {
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { RescisoesService } from './rescisoes.service';
import type { RescisaoDto } from './rescisoes-dto';

const ator = { escritorioId: 'escritorio', usuarioId: 'usuario' };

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
};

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
  dependentes: [],
};

const VINCULO = {
  id: 'vinculo',
  empresaClienteId: 'empresa',
  dataAdmissao: new Date('2023-01-10T00:00:00Z'),
};

// Desligamento em 30/09 com linhas de janeiro a setembro: 9 avos, variáveis zero.
const NOVE_MESES = Array.from({ length: 9 }, (_, i) => ({
  competencia: { mes: i + 1 },
  verbas: [],
}));

function ambiente(linhas: object[] = NOVE_MESES) {
  const auditoria = { registrar: jest.fn() };
  const mestres = {
    salariosDaCompetencia: jest.fn((): Promise<unknown> =>
      Promise.resolve([
        { desde: '2025-01-01', ate: null, valorCentavos: 500_000 },
      ]),
    ),
  };
  const tabelas = { resolver: jest.fn(() => Promise.resolve(TABELAS)) };
  const criptografia = { decifrar: jest.fn() };
  const tx = {
    vinculo: {
      findFirst: jest.fn((): Promise<unknown> => Promise.resolve(VINCULO)),
      update: jest.fn(),
    },
    mestreFolha: {
      findFirst: jest.fn((): Promise<unknown> => Promise.resolve(LINHA_MESTRE)),
    },
    folhaLinha: {
      findMany: jest.fn((): Promise<unknown> => Promise.resolve(linhas)),
    },
    rescisaoCalculo: {
      create: jest.fn(
        ({ data }: { data: Record<string, unknown> }): Promise<unknown> =>
          Promise.resolve({ id: 'rescisao', ...data }),
      ),
    },
  };
  const service = new RescisoesService(
    auditoria,
    mestres as never,
    tabelas,
    criptografia as never,
  );
  return {
    service,
    tx,
    prisma: tx as unknown as Prisma.TransactionClient,
    auditoria,
  };
}

const DTO: RescisaoDto = {
  vinculoId: 'vinculo',
  tipo: 'SEM_JUSTA_CAUSA',
  aviso: 'INDENIZADO',
  dataDesligamento: '2026-09-30',
  saldoSalariosDias: 30,
  feriasVencidasDias: 0,
  feriasVencidasForaDoConcessivo: false,
  avosFeriasProporcionais: 7,
  saldoFgtsCentavos: 1_000_000,
};

describe('simular rescisao', () => {
  it('calcula sem gravar nada e sem auditoria de escrita', async () => {
    const { service, prisma, tx, auditoria } = ambiente();
    const resultado = await service.simular(prisma, ator, DTO);
    expect(resultado.liquido).toBe(resultado.proventos - resultado.deducoes);
    expect(resultado.verbas.some((v) => v.codigo === 'SALDO_SALARIO')).toBe(
      true,
    );
    expect(tx.rescisaoCalculo.create).not.toHaveBeenCalled();
    expect(auditoria.registrar).not.toHaveBeenCalled();
  });

  it('mes do ano sem linha trava o calculo com a mensagem da regra', async () => {
    const { service, prisma } = ambiente([]);
    await expect(service.simular(prisma, ator, DTO)).rejects.toThrow(
      'decimo com meses sem dado de variaveis',
    );
  });

  it('acordo segue bloqueado para definicao do contador', async () => {
    const { service, prisma } = ambiente();
    await expect(
      service.simular(prisma, ator, { ...DTO, tipo: 'ACORDO' }),
    ).rejects.toThrow('rescisao por acordo depende de definicao do contador');
  });

  it('data de desligamento inexistente no calendario: 422', async () => {
    const { service, prisma } = ambiente();
    await expect(
      service.simular(prisma, ator, {
        ...DTO,
        dataDesligamento: '2026-02-30',
      }),
    ).rejects.toThrow('data de desligamento invalida');
  });

  it('desligamento antes da admissao: 422', async () => {
    const { service, prisma } = ambiente();
    await expect(
      service.simular(prisma, ator, {
        ...DTO,
        dataDesligamento: '2022-12-31',
      }),
    ).rejects.toThrow('desligamento antes da admissao');
  });

  it('vinculo de outro escritorio: 404', async () => {
    const { service, prisma, tx } = ambiente();
    tx.vinculo.findFirst.mockResolvedValue(null);
    await expect(service.simular(prisma, ator, DTO)).rejects.toThrow(
      NotFoundException,
    );
  });
});

describe('gravar rescisao', () => {
  it('grava o snapshot com aviso e resultado, arqueta CRIOU e nao desliga o vinculo', async () => {
    const { service, prisma, tx, auditoria } = ambiente();
    const recibo = await service.criar(prisma, ator, DTO);
    expect(recibo.id).toBe('rescisao');
    const [[call]] = tx.rescisaoCalculo.create.mock.calls;
    expect(call.data).toMatchObject({
      escritorioId: 'escritorio',
      empresaClienteId: 'empresa',
      vinculoId: 'vinculo',
      tipo: 'SEM_JUSTA_CAUSA',
    });
    const resultado = call.data.resultado as {
      aviso: string;
      entrada: Record<string, unknown>;
      resultado: { liquido: number };
    };
    expect(resultado.aviso).toBe('INDENIZADO');
    expect(resultado.entrada.saldoSalariosDias).toBe(30);
    expect(resultado.entrada.anosCompletosDeVinculo).toBe(3);
    expect(resultado.resultado.liquido).toBe(recibo.resultado.liquido);
    expect(auditoria.registrar).toHaveBeenCalledWith(
      expect.anything(),
      ator,
      'CRIOU',
      'RescisaoCalculo',
      'rescisao',
    );
    expect(tx.vinculo.update).not.toHaveBeenCalled();
  });

  it('erro de regra nao deixa escrita nem auditoria', async () => {
    const { service, prisma, tx, auditoria } = ambiente([]);
    await expect(service.criar(prisma, ator, DTO)).rejects.toThrow(
      UnprocessableEntityException,
    );
    expect(tx.rescisaoCalculo.create).not.toHaveBeenCalled();
    expect(auditoria.registrar).not.toHaveBeenCalled();
  });
});
