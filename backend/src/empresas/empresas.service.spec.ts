import { randomUUID } from 'node:crypto';
import {
  ConflictException,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AuditoriaService } from '../auditoria/auditoria.service';
import { ModelosService } from '../modelos/modelos.service';
import { TIPOS_PADRAO } from '../modelos/tipos-padrao';
import { TenantPrismaService } from '../prisma/tenant-prisma.service';
import { EmpresasService } from './empresas.service';

const escritorioId = randomUUID();
const usuarioId = randomUUID();
const empresaId = randomUUID();
const modeloId = randomUUID();
const CRIADO_EM = new Date('2026-12-01T12:00:00.000Z');
const CNPJ_VALIDO = '11.222.333/0001-81';

// tx falso: cada delegate guarda o que o service gravou. tenant.run executa fn com esse tx.
function montar(opcoes: { empresaCreate?: jest.Mock } = {}) {
  const empresaCreate =
    opcoes.empresaCreate ??
    jest.fn(({ data }: { data: { nome: string; cnpj: string } }) =>
      Promise.resolve({
        id: empresaId,
        nome: data.nome,
        cnpj: data.cnpj,
        criadoEm: CRIADO_EM,
      }),
    );
  const modeloCreate = jest.fn(() => Promise.resolve({ id: modeloId }));
  const itemCreateMany = jest.fn(() =>
    Promise.resolve({ count: TIPOS_PADRAO.length }),
  );
  const auditoriaCreate = jest.fn(() => Promise.resolve({}));
  const empresaFindFirst = jest.fn(() => Promise.resolve(null));
  const tx = {
    empresaCliente: { create: empresaCreate, findFirst: empresaFindFirst },
    modeloDocumentos: { create: modeloCreate },
    itemModelo: { createMany: itemCreateMany },
    auditoria: { create: auditoriaCreate },
  };
  const run = jest.fn((_esc: string, fn: (t: typeof tx) => Promise<unknown>) =>
    fn(tx),
  );
  const tenant = { run } as unknown as TenantPrismaService;
  const auditoria = new AuditoriaService();
  const modelos = new ModelosService(tenant, auditoria);
  const service = new EmpresasService(tenant, auditoria, modelos);
  return {
    service,
    run,
    empresaCreate,
    modeloCreate,
    itemCreateMany,
    auditoriaCreate,
    empresaFindFirst,
  };
}

const dto = { nome: 'Empresa Teste Ltda', cnpj: CNPJ_VALIDO };

describe('EmpresasService.criar', () => {
  it('grava empresa, modelo padrao e auditoria numa unica transacao, com CNPJ so digitos', async () => {
    const {
      service,
      run,
      empresaCreate,
      modeloCreate,
      itemCreateMany,
      auditoriaCreate,
    } = montar();
    const criada = await service.criar(escritorioId, usuarioId, dto);
    expect(run).toHaveBeenCalledTimes(1);
    expect(run).toHaveBeenCalledWith(escritorioId, expect.any(Function), {
      usuarioId,
    });
    expect(empresaCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: { escritorioId, nome: dto.nome, cnpj: '11222333000181' },
      }),
    );
    expect(modeloCreate).toHaveBeenCalledWith({
      data: { escritorioId, empresaClienteId: empresaId },
      select: { id: true },
    });
    expect(itemCreateMany).toHaveBeenCalledWith({
      data: TIPOS_PADRAO.map((item, ordem) => ({
        escritorioId,
        modeloId,
        tipo: item.tipo,
        obrigatorio: item.obrigatorio,
        ordem,
      })),
    });
    expect(auditoriaCreate).toHaveBeenCalledWith({
      data: {
        escritorioId,
        usuarioId,
        acao: 'CRIOU',
        alvo: `EmpresaCliente:${empresaId}`,
      },
    });
    expect(criada).toEqual({
      id: empresaId,
      nome: dto.nome,
      cnpj: '11222333000181',
      criadoEm: '2026-12-01T12:00:00.000Z',
    });
  });

  it('CNPJ repetido no escritorio: 409 e nada e criado (sem modelo nem auditoria)', async () => {
    const repetido = new Prisma.PrismaClientKnownRequestError('unique', {
      code: 'P2002',
      clientVersion: '6.19.3',
    });
    const { service, modeloCreate, itemCreateMany, auditoriaCreate } = montar({
      empresaCreate: jest.fn(() => Promise.reject(repetido)),
    });
    await expect(
      service.criar(escritorioId, usuarioId, dto),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(modeloCreate).not.toHaveBeenCalled();
    expect(itemCreateMany).not.toHaveBeenCalled();
    expect(auditoriaCreate).not.toHaveBeenCalled();
  });

  it('CNPJ com digito errado: 422 antes de abrir transacao', async () => {
    const { service, run } = montar();
    await expect(
      service.criar(escritorioId, usuarioId, {
        nome: 'X',
        cnpj: '11222333000182',
      }),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);
    expect(run).not.toHaveBeenCalled();
  });
});

describe('EmpresasService.obter', () => {
  it('empresa de outro escritorio ou inexistente: 404 com a mensagem padrao', async () => {
    const { service } = montar();
    await expect(service.obter(escritorioId, empresaId)).rejects.toThrow(
      NotFoundException,
    );
  });
});
