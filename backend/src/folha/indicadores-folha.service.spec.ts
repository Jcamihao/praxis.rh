import { Logger } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { IndicadoresFolhaService } from './indicadores-folha.service';

type Opcoes = {
  ultima?: { ano: number; mes: number } | null;
  competencias?: { id: string; empresaClienteId: string }[];
  verbas?: { codigo: string; valor: number }[];
  consolidacoes?: { dados: unknown }[];
  empresasComFolha?: number;
  contagens?: [number, number, number];
};

function txFalso(opcoes: Opcoes) {
  const tx = {
    competenciaFolha: {
      findFirst: jest.fn(() => Promise.resolve(opcoes.ultima ?? null)),
      findMany: jest.fn(() => Promise.resolve(opcoes.competencias ?? [])),
    },
    folhaVerba: {
      findMany: jest.fn(() => Promise.resolve(opcoes.verbas ?? [])),
    },
    consolidacaoVinculo: {
      findMany: jest.fn(() => Promise.resolve(opcoes.consolidacoes ?? [])),
    },
    empresaCliente: {
      count: jest.fn(() => Promise.resolve(opcoes.empresasComFolha ?? 0)),
    },
    vinculo: { count: jest.fn() },
  };
  const [desligados, ativosInicio, ativosFim] = opcoes.contagens ?? [0, 0, 0];
  tx.vinculo.count
    .mockResolvedValueOnce(desligados)
    .mockResolvedValueOnce(ativosInicio)
    .mockResolvedValueOnce(ativosFim);
  return tx;
}

const consolidacao = (faltas: number, diasUteisMes = 220) => ({
  dados: { faltasInjustificadas: faltas, diasUteisMes },
});

const ATOR = { escritorioId: 'esc', usuarioId: 'usr' };
const HOJE = '2026-12-16';
const DOIS_NA_COMPETENCIA = [
  { id: 'a', empresaClienteId: 'empresa-a' },
  { id: 'b', empresaClienteId: 'empresa-b' },
];
const ULTIMA = { ano: 2026, mes: 11 };

function montar(opcoes: Opcoes) {
  const tx = txFalso(opcoes);
  const auditoria = { registrar: jest.fn() };
  const service = new IndicadoresFolhaService(auditoria);
  return {
    service,
    tx,
    auditoria,
    prisma: tx as unknown as Prisma.TransactionClient,
  };
}

describe('IndicadoresFolhaService.custoDoEscritorio', () => {
  it('sem competencia apurada: null, sem consultar o resto e sem auditoria', async () => {
    const { service, tx, auditoria, prisma } = montar({ ultima: null });
    expect(await service.custoDoEscritorio(prisma, ATOR, HOJE)).toBeNull();
    expect(tx.competenciaFolha.findMany).not.toHaveBeenCalled();
    expect(tx.folhaVerba.findMany).not.toHaveBeenCalled();
    expect(auditoria.registrar).not.toHaveBeenCalled();
  });

  it('usa a competencia mais recente, soma HE e faltas, e grava uma auditoria LEU', async () => {
    const { service, tx, auditoria, prisma } = montar({
      ultima: ULTIMA,
      competencias: DOIS_NA_COMPETENCIA,
      verbas: [
        { codigo: 'HE50', valor: 1000 },
        { codigo: 'DSR_HE', valor: 200 },
      ],
      consolidacoes: [consolidacao(11), consolidacao(11)],
      empresasComFolha: 2,
    });
    const custo = await service.custoDoEscritorio(prisma, ATOR, HOJE);
    expect(custo).toEqual({
      competencia: ULTIMA,
      empresasNaCompetencia: 2,
      empresasComFolha: 2,
      heCentavos: 1200,
      absenteismoBps: 500,
      rotatividade12mBps: null,
    });
    expect(tx.competenciaFolha.findMany.mock.calls[0][0].where).toMatchObject(
      ULTIMA,
    );
    expect(auditoria.registrar).toHaveBeenCalledTimes(1);
    expect(auditoria.registrar).toHaveBeenCalledWith(
      prisma,
      ATOR,
      'LEU',
      'CompetenciaFolha',
    );
  });

  it('competencia parcial: mostra quantas empresas entraram e quantas tem folha', async () => {
    const { service, prisma } = montar({
      ultima: ULTIMA,
      competencias: [{ id: 'a', empresaClienteId: 'empresa-a' }],
      empresasComFolha: 2,
    });
    const custo = await service.custoDoEscritorio(prisma, ATOR, HOJE);
    expect(custo?.empresasNaCompetencia).toBe(1);
    expect(custo?.empresasComFolha).toBe(2);
  });

  it('sem consolidacao: absenteismo null, HE zero, sem NaN', async () => {
    const { service, prisma } = montar({
      ultima: ULTIMA,
      competencias: DOIS_NA_COMPETENCIA,
    });
    const custo = await service.custoDoEscritorio(prisma, ATOR, HOJE);
    expect(custo?.absenteismoBps).toBeNull();
    expect(custo?.heCentavos).toBe(0);
  });

  it('dias uteis diferentes entre consolidacoes: denominador e a soma (4 sobre 43 = 930 bps)', async () => {
    const { service, prisma } = montar({
      ultima: ULTIMA,
      competencias: DOIS_NA_COMPETENCIA,
      consolidacoes: [consolidacao(2, 22), consolidacao(2, 21)],
    });
    const custo = await service.custoDoEscritorio(prisma, ATOR, HOJE);
    expect(custo?.absenteismoBps).toBe(930);
  });

  it('snapshot invalido e ignorado e registrado; os validos continuam valendo', async () => {
    const aviso = jest
      .spyOn(Logger.prototype, 'warn')
      .mockImplementation(() => undefined);
    try {
      const { service, prisma } = montar({
        ultima: ULTIMA,
        competencias: DOIS_NA_COMPETENCIA,
        consolidacoes: [
          consolidacao(2, 20),
          { dados: { faltasInjustificadas: '2', diasUteisMes: 20 } },
          { dados: { diasUteisMes: 20 } },
        ],
      });
      const custo = await service.custoDoEscritorio(prisma, ATOR, HOJE);
      expect(custo?.absenteismoBps).toBe(1000);
      expect(aviso).toHaveBeenCalledTimes(1);
    } finally {
      aviso.mockRestore();
    }
  });

  it('so snapshots invalidos: absenteismo null, sem NaN nem excecao', async () => {
    const { service, prisma } = montar({
      ultima: ULTIMA,
      competencias: DOIS_NA_COMPETENCIA,
      consolidacoes: [{ dados: {} }],
    });
    const custo = await service.custoDoEscritorio(prisma, ATOR, HOJE);
    expect(custo?.absenteismoBps).toBeNull();
  });

  it('rotatividade: so empresas da competencia, janela de 12 meses e medias de ativos', async () => {
    const { service, tx, prisma } = montar({
      ultima: ULTIMA,
      competencias: DOIS_NA_COMPETENCIA,
      contagens: [6, 40, 50],
    });
    const custo = await service.custoDoEscritorio(prisma, ATOR, HOJE);
    expect(custo?.rotatividade12mBps).toBe(1333);
    const [desligados] = tx.vinculo.count.mock.calls[0] as [
      { where: { dataDesligamento: unknown; empresaClienteId: unknown } },
    ];
    expect(desligados.where.dataDesligamento).toEqual({
      gt: new Date('2025-12-16T00:00:00.000Z'),
      lte: new Date('2026-12-16T00:00:00.000Z'),
    });
    expect(desligados.where.empresaClienteId).toEqual({
      in: ['empresa-a', 'empresa-b'],
    });
  });

  it('sem vinculos: rotatividade null', async () => {
    const { service, prisma } = montar({
      ultima: ULTIMA,
      competencias: DOIS_NA_COMPETENCIA,
    });
    const custo = await service.custoDoEscritorio(prisma, ATOR, HOJE);
    expect(custo?.rotatividade12mBps).toBeNull();
  });
});
