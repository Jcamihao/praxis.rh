import {
  BadRequestException,
  ConflictException,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { DescontosFolhaService } from './descontos.service';

const ator = { escritorioId: 'escritorio', usuarioId: 'usuario' };
const agora = new Date('2026-12-19T12:00:00Z');

function ambiente(
  opcoes: {
    estado?: 'FECHADA' | 'CALCULADA';
    semVinculo?: boolean;
    semConsolidacao?: boolean;
    updateCount?: number;
    agora?: Date;
  } = {},
) {
  const competencias = {
    travarPara: jest.fn(() => {
      if (opcoes.estado === 'FECHADA')
        throw new ConflictException('competencia fechada');
      return {
        id: 'competencia',
        empresaClienteId: 'empresa',
        estado: 'CONSOLIDADA',
      };
    }),
  };
  const auditoria = { registrar: jest.fn() };
  const criptografia = {
    cifrar: jest.fn((_esc: string, texto: string) => `C(${texto})`),
    decifrar: jest.fn((_esc: string, cifrado: string) => cifrado.slice(2, -1)),
  };
  const tx = {
    vinculo: {
      findFirst: jest.fn(() => (opcoes.semVinculo ? null : { id: 'vinculo' })),
    },
    consolidacaoVinculo: {
      findFirst: jest.fn(() =>
        opcoes.semConsolidacao ? null : { id: 'snap' },
      ),
    },
    descontoFolha: {
      create: jest.fn(
        ({
          data,
        }: {
          data: {
            id: string;
            competenciaId: string;
            vinculoId: string;
            tipo: string;
            valorCentavos: number;
          };
        }) => ({
          id: data.id,
          competenciaId: data.competenciaId,
          vinculoId: data.vinculoId,
          tipo: data.tipo,
          valorCentavos: data.valorCentavos,
          situacao: 'PROPOSTO',
        }),
      ),
      findFirst: jest.fn(() => ({ competenciaId: 'competencia' })),
      updateMany: jest.fn(() => ({ count: opcoes.updateCount ?? 1 })),
      findMany: jest.fn(() => []),
    },
    competenciaFolha: { findFirst: jest.fn(() => ({ id: 'competencia' })) },
  };
  const relogio = () => opcoes.agora ?? agora;
  const servico = new DescontosFolhaService(
    auditoria,
    competencias as never,
    criptografia as never,
    relogio,
  );
  return {
    servico,
    tx,
    auditoria,
    criptografia,
    txSimulada: tx as unknown as Prisma.TransactionClient,
  };
}

const dto = {
  competenciaId: '00000000-0000-4000-8000-000000000001',
  vinculoId: '00000000-0000-4000-8000-000000000002',
  tipo: 'OUTROS' as const,
  valorCentavos: 4_500,
  descricao: 'Caneca de equipe',
  autorizacaoEm: '2026-12-10',
  autorizacaoRef: 'pasta RH, folha 3',
};

describe('DescontosFolhaService.propor', () => {
  it('grava PROPOSTO com descricao e referencia cifradas, audita sem valor nem texto', async () => {
    const { servico, txSimulada, tx, auditoria, criptografia } = ambiente();
    const recibo = await servico.propor(txSimulada, ator, dto);
    expect(recibo.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(recibo).toEqual({
      id: recibo.id,
      competenciaId: dto.competenciaId,
      vinculoId: dto.vinculoId,
      tipo: 'OUTROS',
      valorCentavos: 4_500,
      situacao: 'PROPOSTO',
    });
    const data = tx.descontoFolha.create.mock.calls[0][0].data;
    expect(data.descricao).toBe(`C(Caneca de equipe)`);
    expect(data.autorizacaoRef).toBe('C(pasta RH, folha 3)');
    expect(data.autorizacaoEm).toEqual(new Date('2026-12-10T00:00:00Z'));
    expect(data.propostoPorId).toBe('usuario');
    expect(criptografia.cifrar).toHaveBeenCalledWith(
      'escritorio',
      'Caneca de equipe',
      expect.stringContaining('DescontoFolha|descricao|'),
    );
    expect(auditoria.registrar).toHaveBeenCalledWith(
      txSimulada,
      ator,
      'PROPOS_DESCONTO_FOLHA',
      'DescontoFolha',
      recibo.id,
    );
    expect(JSON.stringify(auditoria.registrar.mock.calls)).not.toContain(
      '4500',
    );
    expect(JSON.stringify(auditoria.registrar.mock.calls)).not.toContain(
      'Caneca',
    );
  });

  it('OUTROS sem descricao: 400, nada gravado', async () => {
    const { servico, txSimulada, tx } = ambiente();
    await expect(
      servico.propor(txSimulada, ator, { ...dto, descricao: undefined }),
    ).rejects.toThrow(BadRequestException);
    expect(tx.descontoFolha.create).not.toHaveBeenCalled();
  });

  it('autorizacao futura: 400', async () => {
    const { servico, txSimulada, tx } = ambiente();
    await expect(
      servico.propor(txSimulada, ator, { ...dto, autorizacaoEm: '2026-12-20' }),
    ).rejects.toThrow(BadRequestException);
    expect(tx.descontoFolha.create).not.toHaveBeenCalled();
  });

  it('hoje e o dia civil de Sao Paulo, nao o de UTC (22h de SP ja e dia seguinte em UTC)', async () => {
    const noite = new Date('2026-12-20T01:00:00Z');
    const a = ambiente({ agora: noite });
    await expect(
      a.servico.propor(a.txSimulada, ator, {
        ...dto,
        autorizacaoEm: '2026-12-20',
      }),
    ).rejects.toThrow(BadRequestException);
    await expect(
      a.servico.propor(a.txSimulada, ator, {
        ...dto,
        autorizacaoEm: '2026-12-19',
      }),
    ).resolves.toBeDefined();
  });

  it('madrugada UTC ainda e o dia anterior em SP: o dia de UTC e futuro', async () => {
    const a = ambiente({ agora: new Date('2026-12-19T02:00:00Z') });
    await expect(
      a.servico.propor(a.txSimulada, ator, {
        ...dto,
        autorizacaoEm: '2026-12-19',
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('competencia FECHADA: 409 do lock, nada gravado', async () => {
    const { servico, txSimulada, tx } = ambiente({ estado: 'FECHADA' });
    await expect(servico.propor(txSimulada, ator, dto)).rejects.toThrow(
      ConflictException,
    );
    expect(tx.descontoFolha.create).not.toHaveBeenCalled();
  });

  it('vinculo de outro escritorio ou inexistente: 404', async () => {
    const { servico, txSimulada } = ambiente({ semVinculo: true });
    await expect(servico.propor(txSimulada, ator, dto)).rejects.toThrow(
      NotFoundException,
    );
  });

  it('vinculo sem consolidacao: 422', async () => {
    const { servico, txSimulada } = ambiente({ semConsolidacao: true });
    await expect(servico.propor(txSimulada, ator, dto)).rejects.toThrow(
      UnprocessableEntityException,
    );
  });
});

describe('DescontosFolhaService.aprovar e cancelar', () => {
  it('aprovar grava APROVADO com quem aprovou e audita APROVOU', async () => {
    const { servico, txSimulada, tx, auditoria } = ambiente();
    const recibo = await servico.aprovar(txSimulada, ator, 'desconto-1');
    expect(recibo).toEqual({
      id: 'desconto-1',
      situacao: 'APROVADO',
      aprovadoEm: agora,
    });
    expect(tx.descontoFolha.updateMany).toHaveBeenCalledWith({
      where: {
        id: 'desconto-1',
        escritorioId: 'escritorio',
        situacao: 'PROPOSTO',
      },
      data: {
        situacao: 'APROVADO',
        aprovadoPorId: 'usuario',
        aprovadoEm: agora,
      },
    });
    expect(auditoria.registrar).toHaveBeenCalledWith(
      txSimulada,
      ator,
      'APROVOU_DESCONTO_FOLHA',
      'DescontoFolha',
      'desconto-1',
    );
  });

  it('aprovar duas vezes: 409 (nada mais gravado)', async () => {
    const { servico, txSimulada, auditoria } = ambiente({ updateCount: 0 });
    await expect(
      servico.aprovar(txSimulada, ator, 'desconto-1'),
    ).rejects.toThrow(ConflictException);
    expect(auditoria.registrar).not.toHaveBeenCalled();
  });

  it('desconto de outro escritorio ou inexistente: 404', async () => {
    const { servico, txSimulada, tx } = ambiente();
    tx.descontoFolha.findFirst.mockReturnValueOnce(null as never);
    await expect(servico.aprovar(txSimulada, ator, 'x')).rejects.toThrow(
      NotFoundException,
    );
  });

  it('aprovar em competencia FECHADA: 409 do lock, nada gravado', async () => {
    const { servico, txSimulada, tx, auditoria } = ambiente({
      estado: 'FECHADA',
    });
    await expect(
      servico.aprovar(txSimulada, ator, 'desconto-1'),
    ).rejects.toThrow(ConflictException);
    expect(tx.descontoFolha.updateMany).not.toHaveBeenCalled();
    expect(auditoria.registrar).not.toHaveBeenCalled();
  });

  it('a busca do desconto e do escritorio do token', async () => {
    const { servico, txSimulada, tx } = ambiente();
    await servico.aprovar(txSimulada, ator, 'desconto-1');
    expect(tx.descontoFolha.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'desconto-1', escritorioId: ator.escritorioId },
      }),
    );
  });

  it('cancelar grava CANCELADO e audita CANCELOU', async () => {
    const { servico, txSimulada, tx, auditoria } = ambiente();
    const recibo = await servico.cancelar(txSimulada, ator, 'desconto-1');
    expect(recibo).toEqual({ id: 'desconto-1', situacao: 'CANCELADO' });
    const [{ where }] = (
      tx.descontoFolha.updateMany.mock.calls as unknown as [
        { where: { situacao: unknown } },
      ][]
    )[0];
    expect(where.situacao).toEqual({ in: ['PROPOSTO', 'APROVADO'] });
    expect(auditoria.registrar).toHaveBeenCalledWith(
      txSimulada,
      ator,
      'CANCELOU_DESCONTO_FOLHA',
      'DescontoFolha',
      'desconto-1',
    );
  });

  it('cancelar ja cancelado: 409', async () => {
    const { servico, txSimulada } = ambiente({ updateCount: 0 });
    await expect(
      servico.cancelar(txSimulada, ator, 'desconto-1'),
    ).rejects.toThrow(ConflictException);
  });

  it('cancelar em competencia FECHADA: 409 do lock', async () => {
    const { servico, txSimulada, tx } = ambiente({ estado: 'FECHADA' });
    await expect(
      servico.cancelar(txSimulada, ator, 'desconto-1'),
    ).rejects.toThrow(ConflictException);
    expect(tx.descontoFolha.updateMany).not.toHaveBeenCalled();
  });
});
