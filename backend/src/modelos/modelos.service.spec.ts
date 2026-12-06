import { randomUUID } from 'node:crypto';
import {
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { AuditoriaService } from '../auditoria/auditoria.service';
import { TenantPrismaService } from '../prisma/tenant-prisma.service';
import { ModelosService } from './modelos.service';

const escritorioId = randomUUID();
const usuarioId = randomUUID();
const empresaId = randomUUID();
const modeloId = randomUUID();

function montar(modeloEncontrado: object | null = { id: modeloId }) {
  const modeloFindFirst = jest.fn(() => Promise.resolve(modeloEncontrado));
  const itemDeleteMany = jest.fn(() => Promise.resolve({ count: 0 }));
  const itemCreateMany = jest.fn(() => Promise.resolve({ count: 0 }));
  const auditoriaCreate = jest.fn(() => Promise.resolve({}));
  const trava = jest.fn(() => Promise.resolve(0));
  const tx = {
    $executeRaw: trava,
    modeloDocumentos: { findFirst: modeloFindFirst },
    itemModelo: { deleteMany: itemDeleteMany, createMany: itemCreateMany },
    auditoria: { create: auditoriaCreate },
  };
  const run = jest.fn((_esc: string, fn: (t: typeof tx) => Promise<unknown>) =>
    fn(tx),
  );
  const tenant = { run } as unknown as TenantPrismaService;
  const service = new ModelosService(tenant, new AuditoriaService());
  return {
    service,
    run,
    modeloFindFirst,
    itemDeleteMany,
    itemCreateMany,
    auditoriaCreate,
    trava,
  };
}

const novos = [
  { tipo: 'CPF', obrigatorio: true },
  { tipo: 'FOTO_3X4', obrigatorio: false },
];

describe('ModelosService.substituir', () => {
  it('troca os itens (apaga os antigos, grava os novos na ordem) e audita ALTEROU ModeloDocumentos', async () => {
    const {
      service,
      run,
      itemDeleteMany,
      itemCreateMany,
      auditoriaCreate,
      trava,
    } = montar();
    const salvos = await service.substituir(
      escritorioId,
      usuarioId,
      empresaId,
      novos,
    );
    expect(run).toHaveBeenCalledWith(escritorioId, expect.any(Function), {
      usuarioId,
    });
    expect(trava).toHaveBeenCalledTimes(1);
    expect(trava.mock.invocationCallOrder[0]).toBeLessThan(
      itemDeleteMany.mock.invocationCallOrder[0],
    );
    expect(itemDeleteMany).toHaveBeenCalledWith({
      where: { modeloId, escritorioId },
    });
    expect(itemCreateMany).toHaveBeenCalledWith({
      data: [
        { escritorioId, modeloId, tipo: 'CPF', obrigatorio: true, ordem: 0 },
        {
          escritorioId,
          modeloId,
          tipo: 'FOTO_3X4',
          obrigatorio: false,
          ordem: 1,
        },
      ],
    });
    expect(auditoriaCreate).toHaveBeenCalledWith({
      data: {
        escritorioId,
        usuarioId,
        acao: 'ALTEROU',
        alvo: `ModeloDocumentos:${modeloId}`,
      },
    });
    expect(salvos).toEqual(novos);
  });

  it('tipo repetido: 422 sem abrir transacao', async () => {
    const { service, run } = montar();
    await expect(
      service.substituir(escritorioId, usuarioId, empresaId, [
        { tipo: 'CPF', obrigatorio: true },
        { tipo: 'CPF', obrigatorio: false },
      ]),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);
    expect(run).not.toHaveBeenCalled();
  });

  it('lista vazia: 422 sem abrir transacao', async () => {
    const { service, run } = montar();
    await expect(
      service.substituir(escritorioId, usuarioId, empresaId, []),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);
    expect(run).not.toHaveBeenCalled();
  });

  it('empresa sem modelo no escritorio: 404 e nada gravado', async () => {
    const { service, itemDeleteMany, itemCreateMany, auditoriaCreate } =
      montar(null);
    await expect(
      service.substituir(escritorioId, usuarioId, empresaId, novos),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(itemDeleteMany).not.toHaveBeenCalled();
    expect(itemCreateMany).not.toHaveBeenCalled();
    expect(auditoriaCreate).not.toHaveBeenCalled();
  });
});

describe('ModelosService.obter', () => {
  it('devolve os itens do modelo da empresa, na ordem gravada', async () => {
    const { service, modeloFindFirst } = montar({
      id: modeloId,
      itens: novos,
    });
    await expect(service.obter(escritorioId, empresaId)).resolves.toEqual(
      novos,
    );
    expect(modeloFindFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { empresaClienteId: empresaId, escritorioId },
      }),
    );
  });
});
