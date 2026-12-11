import { ConflictException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { AdiantamentosService } from './adiantamentos.service';

const ator = { escritorioId: 'escritorio', usuarioId: 'usuario' };

function ambiente(estado: 'ABERTA' | 'CONSOLIDADA' = 'CONSOLIDADA') {
  const competencias = {
    travarPara: jest.fn(() => {
      if (estado === 'ABERTA')
        throw new ConflictException('transicao invalida');
      return {
        id: 'competencia',
        empresaClienteId: 'empresa',
        ano: 2026,
        mes: 3,
        estado,
      };
    }),
  };
  const auditoria = { registrar: jest.fn() };
  const tx = {
    vinculo: {
      findFirst: jest.fn(() => ({ id: 'vinculo' })),
    },
    consolidacaoVinculo: {
      findFirst: jest.fn().mockResolvedValue({ id: 'snapshot' }),
    },
    adiantamentoFolha: {
      create: jest.fn(({ data }: { data: object }) => ({
        id: 'adiantamento',
        ...data,
      })),
    },
  };
  const servico = new AdiantamentosService(auditoria, competencias as never);
  return {
    servico,
    tx,
    auditoria,
    txSimulada: tx as unknown as Prisma.TransactionClient,
  };
}

const dto = {
  vinculoId: '00000000-0000-4000-8000-000000000001',
  valorCentavos: 50_000,
  diaPlanejado: '2026-03-10',
};

describe('AdiantamentosService.criar', () => {
  it('lanca na competencia consolidada, grava o dia e audita CRIOU', async () => {
    const { servico, txSimulada, tx, auditoria } = ambiente();
    const recibo = await servico.criar(txSimulada, ator, 'competencia', dto);
    expect(recibo).toEqual({
      id: 'adiantamento',
      competenciaId: 'competencia',
      vinculoId: 'vinculo',
      valor: 50_000,
      diaPlanejado: '2026-03-10',
    });
    expect(tx.adiantamentoFolha.create).toHaveBeenCalledWith({
      data: {
        escritorioId: 'escritorio',
        empresaClienteId: 'empresa',
        competenciaId: 'competencia',
        vinculoId: 'vinculo',
        valor: 50_000,
        diaPlanejado: new Date('2026-03-10T00:00:00Z'),
        criadoPorId: 'usuario',
      },
      select: {
        id: true,
        competenciaId: true,
        vinculoId: true,
        valor: true,
        diaPlanejado: true,
      },
    });
    expect(auditoria.registrar).toHaveBeenCalledWith(
      txSimulada,
      ator,
      'CRIOU',
      'AdiantamentoFolha',
      'adiantamento',
    );
  });

  it('competencia ABERTA ou FECHADA: 409 do travarPara, nada gravado', async () => {
    const { servico, txSimulada, tx } = ambiente('ABERTA');
    await expect(
      servico.criar(txSimulada, ator, 'competencia', dto),
    ).rejects.toThrow('transicao invalida');
    expect(tx.adiantamentoFolha.create).not.toHaveBeenCalled();
  });

  it('vinculo de outra empresa: 404', async () => {
    const { servico, txSimulada, tx } = ambiente();
    tx.vinculo.findFirst.mockResolvedValue(null);
    await expect(
      servico.criar(txSimulada, ator, 'competencia', dto),
    ).rejects.toThrow('vinculo nao encontrado');
  });

  it('vínculo sem snapshot não admite um adiantamento que o recálculo não pode incluir', async () => {
    const { servico, txSimulada, tx } = ambiente();
    tx.consolidacaoVinculo.findFirst.mockResolvedValue(null);
    await expect(
      servico.criar(txSimulada, ator, 'competencia', dto),
    ).rejects.toThrow('vinculo sem consolidacao na competencia');
    expect(tx.adiantamentoFolha.create).not.toHaveBeenCalled();
  });

  it('dia planejado que nao existe no calendario: 422', async () => {
    const { servico, txSimulada, tx } = ambiente();
    await expect(
      servico.criar(txSimulada, ator, 'competencia', {
        ...dto,
        diaPlanejado: '2026-02-30',
      }),
    ).rejects.toThrow('dia planejado invalido');
    expect(tx.adiantamentoFolha.create).not.toHaveBeenCalled();
  });

  it('sem dia planejado: cria com nulo', async () => {
    const { servico, txSimulada, tx } = ambiente();
    const { valorCentavos, vinculoId } = dto;
    const recibo = await servico.criar(txSimulada, ator, 'competencia', {
      valorCentavos,
      vinculoId,
    });
    expect(recibo.diaPlanejado).toBeNull();
    expect(tx.adiantamentoFolha.create).toHaveBeenCalledWith({
      data: {
        escritorioId: 'escritorio',
        empresaClienteId: 'empresa',
        competenciaId: 'competencia',
        vinculoId: 'vinculo',
        valor: 50_000,
        diaPlanejado: null,
        criadoPorId: 'usuario',
      },
      select: {
        id: true,
        competenciaId: true,
        vinculoId: true,
        valor: true,
        diaPlanejado: true,
      },
    });
  });
});
