import { randomUUID } from 'node:crypto';
import {
  ConflictException,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { AuditoriaService } from '../auditoria/auditoria.service';
import { ModelosService } from '../modelos/modelos.service';
import { TenantPrismaService } from '../prisma/tenant-prisma.service';
import { PessoasService } from '../pessoas/pessoas.service';
import { LinkCandidatoService } from '../links/link-candidato.service';
import type { Prisma } from '@prisma/client';
import { AdmissoesService } from './admissoes.service';

const escritorioId = randomUUID();
const usuarioId = randomUUID();
const empresaId = randomUUID();
const pessoaId = randomUUID();
const admissaoId = randomUUID();
const AGORA = new Date('2026-12-01T12:00:00.000Z');
const SETE_DIAS_MS = 7 * 24 * 60 * 60 * 1000;
const ITENS = [
  { tipo: 'RG_CNH', obrigatorio: true },
  { tipo: 'FOTO_3X4', obrigatorio: false },
];
const DTO = {
  empresaClienteId: empresaId,
  pessoaId,
  cargo: 'Auxiliar administrativo',
  dataInicio: '2026-12-15',
};

type Opcoes = {
  empresa?: { id: string } | null;
  pessoa?: { id: string } | null;
  statusAtual?: string | null;
};

// tx falso: cada delegate guarda o que o service gravou. tenant.run executa fn com esse tx.
function montar(opcoes: Opcoes = {}) {
  const empresaAchada =
    opcoes.empresa === undefined ? { id: empresaId } : opcoes.empresa;
  const pessoaAchada =
    opcoes.pessoa === undefined ? { id: pessoaId } : opcoes.pessoa;
  const statusAtual =
    opcoes.statusAtual === undefined
      ? 'AGUARDANDO_CANDIDATO'
      : opcoes.statusAtual;
  const admissaoCreate = jest.fn<Promise<{ id: string }>, [unknown]>(() =>
    Promise.resolve({ id: admissaoId }),
  );
  const documentoCreateMany = jest.fn(() =>
    Promise.resolve({ count: ITENS.length }),
  );
  const auditoriaCreate = jest.fn(() => Promise.resolve({}));
  const tx = {
    empresaCliente: {
      findFirst: jest.fn(() => Promise.resolve(empresaAchada)),
    },
    pessoa: { findFirst: jest.fn(() => Promise.resolve(pessoaAchada)) },
    modeloDocumentos: {
      findFirst: jest.fn(() =>
        Promise.resolve({ id: randomUUID(), itens: ITENS }),
      ),
    },
    admissao: { create: admissaoCreate },
    documentoEnviado: { createMany: documentoCreateMany },
    auditoria: { create: auditoriaCreate },
    $queryRaw: jest.fn(() =>
      Promise.resolve(statusAtual === null ? [] : [{ status: statusAtual }]),
    ),
  };
  const run = jest.fn((_esc: string, fn: (t: typeof tx) => Promise<unknown>) =>
    fn(tx),
  );
  const tenant = { run } as unknown as TenantPrismaService;
  const auditoria = new AuditoriaService();
  const links = new LinkCandidatoService(auditoria);
  const linksCriar = jest.spyOn(links, 'criar');
  linksCriar.mockResolvedValue({
    token: 'a'.repeat(43),
    expiraEm: new Date(AGORA.getTime() + SETE_DIAS_MS),
  });
  const service = new AdmissoesService(
    tenant,
    auditoria,
    new ModelosService(tenant, auditoria),
    {} as PessoasService,
    links,
  );
  return {
    service,
    run,
    tx,
    admissaoCreate,
    documentoCreateMany,
    auditoriaCreate,
    linksCriar,
  };
}

beforeEach(() => {
  jest.useFakeTimers().setSystemTime(AGORA);
});

afterEach(() => {
  jest.useRealTimers();
});

describe('AdmissoesService.criar', () => {
  it('cria admissao AGUARDANDO_CANDIDATO, um documento PENDENTE por item do modelo, e o link', async () => {
    const { service, run, admissaoCreate, documentoCreateMany, linksCriar } =
      montar();
    const criada = await service.criar(escritorioId, usuarioId, DTO);
    expect(run).toHaveBeenCalledWith(escritorioId, expect.any(Function), {
      usuarioId,
    });
    const dadosGravados = (
      admissaoCreate.mock.calls[0][0] as { data: Record<string, unknown> }
    ).data;
    expect(dadosGravados).toMatchObject({
      escritorioId,
      empresaClienteId: empresaId,
      pessoaId,
      cargo: DTO.cargo,
      status: 'AGUARDANDO_CANDIDATO',
      criadoPorId: usuarioId,
    });
    const dataInicio = (
      admissaoCreate.mock.calls[0][0] as { data: { dataInicio: Date } }
    ).data.dataInicio;
    expect(dataInicio.toISOString()).toBe('2026-12-15T00:00:00.000Z');
    expect(documentoCreateMany).toHaveBeenCalledWith({
      data: ITENS.map((item) => ({
        escritorioId,
        admissaoId,
        tipo: item.tipo,
        obrigatorio: item.obrigatorio,
        status: 'PENDENTE',
      })),
    });
    expect(linksCriar).toHaveBeenCalledWith(
      expect.anything(),
      { escritorioId, usuarioId },
      admissaoId,
      AGORA,
    );
    expect(criada).toEqual({
      id: admissaoId,
      token: 'a'.repeat(43),
      linkExpiraEm: new Date(AGORA.getTime() + SETE_DIAS_MS).toISOString(),
    });
  });

  it('audita CRIOU Admissao dentro da mesma transacao', async () => {
    const { service, auditoriaCreate } = montar();
    await service.criar(escritorioId, usuarioId, DTO);
    expect(auditoriaCreate).toHaveBeenCalledWith({
      data: {
        escritorioId,
        usuarioId,
        acao: 'CRIOU',
        alvo: `Admissao:${admissaoId}`,
      },
    });
  });

  it('empresa de outro escritorio ou inexistente: 404 e nada criado', async () => {
    const { service, admissaoCreate } = montar({ empresa: null });
    await expect(service.criar(escritorioId, usuarioId, DTO)).rejects.toThrow(
      NotFoundException,
    );
    expect(admissaoCreate).not.toHaveBeenCalled();
  });

  it('pessoa inexistente no escritorio: 404 e nada criado', async () => {
    const { service, admissaoCreate } = montar({ pessoa: null });
    await expect(service.criar(escritorioId, usuarioId, DTO)).rejects.toThrow(
      NotFoundException,
    );
    expect(admissaoCreate).not.toHaveBeenCalled();
  });

  it('data que nao existe (2026-02-30): 422 antes de abrir transacao', async () => {
    const { service, run } = montar();
    await expect(
      service.criar(escritorioId, usuarioId, {
        ...DTO,
        dataInicio: '2026-02-30',
      }),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);
    expect(run).not.toHaveBeenCalled();
  });
});

describe('AdmissoesService.novoLink', () => {
  it('admissao aberta: gera link novo pela mesma transacao', async () => {
    const { service, linksCriar } = montar({ statusAtual: 'EM_CONFERENCIA' });
    const link = await service.novoLink(escritorioId, usuarioId, admissaoId);
    expect(linksCriar).toHaveBeenCalledWith(
      expect.anything(),
      { escritorioId, usuarioId },
      admissaoId,
      AGORA,
    );
    expect(link.token).toHaveLength(43);
  });

  it.each(['COMPLETA', 'EXPORTADA', 'CANCELADA'])(
    'admissao %s: 409 e nenhum link novo',
    async (status) => {
      const { service, linksCriar } = montar({ statusAtual: status });
      await expect(
        service.novoLink(escritorioId, usuarioId, admissaoId),
      ).rejects.toThrow(ConflictException);
      expect(linksCriar).not.toHaveBeenCalled();
    },
  );

  it('admissao de outro escritorio ou inexistente: 404 (lock nao acha linha)', async () => {
    const { service, linksCriar } = montar({ statusAtual: null });
    await expect(
      service.novoLink(escritorioId, usuarioId, admissaoId),
    ).rejects.toThrow(NotFoundException);
    expect(linksCriar).not.toHaveBeenCalled();
  });
});

describe('AdmissoesService.lerDetalhe: linksGerados e exportadoEm', () => {
  const LINHA = {
    id: admissaoId,
    pessoaId,
    empresaClienteId: empresaId,
    cargo: 'Auxiliar administrativo',
    dataInicio: new Date('2026-12-15T00:00:00.000Z'),
    status: 'EXPORTADA',
    empresa: { nome: 'Praxis Ltda' },
    documentos: [],
    _count: { links: 2 },
    exportadoEm: new Date('2026-12-02T15:30:00.000Z'),
  };
  const PESSOA = {
    id: pessoaId,
    nome: 'Maria Teste',
    cpf: null,
    rg: null,
    nascimento: null,
    endereco: null,
    telefone: null,
  };

  function montarLeitura(linha: unknown) {
    const tx = {
      admissao: { findFirst: jest.fn(() => Promise.resolve(linha)) },
    };
    const pessoas = { ler: jest.fn(() => Promise.resolve(PESSOA)) };
    const service = new AdmissoesService(
      {} as TenantPrismaService,
      new AuditoriaService(),
      {} as ModelosService,
      pessoas as unknown as PessoasService,
      {} as LinkCandidatoService,
    );
    return { service, tx };
  }

  it('conta todos os links gerados, inclusive revogados, e devolve exportadoEm em ISO', async () => {
    const { service, tx } = montarLeitura(LINHA);
    const dto = await service.lerDetalhe(
      tx as unknown as Prisma.TransactionClient,
      escritorioId,
      admissaoId,
    );
    expect(dto.linksGerados).toBe(2);
    expect(dto.exportadoEm).toBe('2026-12-02T15:30:00.000Z');
  });

  it('exportadoEm nulo quando a admissao ainda nao foi exportada', async () => {
    const { service, tx } = montarLeitura({
      ...LINHA,
      status: 'COMPLETA',
      exportadoEm: null,
      _count: { links: 0 },
    });
    const dto = await service.lerDetalhe(
      tx as unknown as Prisma.TransactionClient,
      escritorioId,
      admissaoId,
    );
    expect(dto.linksGerados).toBe(0);
    expect(dto.exportadoEm).toBeNull();
  });
});
