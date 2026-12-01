import { randomUUID } from 'node:crypto';
import {
  ConflictException,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import type { ArmazenamentoDocumento } from '../armazenamento/armazenamento-documento';
import { AuditoriaService } from '../auditoria/auditoria.service';
import { ModelosService } from '../modelos/modelos.service';
import { TenantPrismaService } from '../prisma/tenant-prisma.service';
import { PessoasService } from '../pessoas/pessoas.service';
import { LinkCandidatoService } from '../links/link-candidato.service';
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

  it.each(['COMPLETA', 'CANCELADA'])(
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

type DocEstado = {
  id: string;
  admissaoId: string;
  tipo: string;
  obrigatorio: boolean;
  status: string;
  mime: string | null;
  arquivoId: string | null;
  conferidoPor: string | null;
  conferidoEm: Date | null;
};

type EstadoConferencia = { status: string | null; documentos: DocEstado[] };

const DOC_RG = randomUUID();
const DOC_CPF = randomUUID();
const ADMISSAO_ALHEIA = randomUUID();
const PESSOA_COMPLETA = {
  id: pessoaId,
  nome: 'Maria Teste',
  cpf: '52998224725',
  rg: '12.345.678-9',
  nascimento: '1990-05-17',
  endereco: 'Rua Exemplo, 100, Centro',
  telefone: '11999990000',
};

function documento(
  id: string,
  tipo: string,
  status: string,
  obrigatorio = true,
): DocEstado {
  const enviado = status !== 'PENDENTE';
  return {
    id,
    admissaoId,
    tipo,
    obrigatorio,
    status,
    mime: enviado ? 'application/pdf' : null,
    arquivoId: enviado ? randomUUID() : null,
    conferidoPor: null,
    conferidoEm: null,
  };
}

// tx com estado: o lock devolve o status atual, a admissao e os documentos refletem o que foi gravado.
function montarConferencia(
  inicial: EstadoConferencia,
  leitor: jest.Mock = jest.fn(),
) {
  const estado: EstadoConferencia = {
    status: inicial.status,
    documentos: inicial.documentos.map((d) => ({ ...d })),
  };
  const auditoriaCreate = jest.fn(() => Promise.resolve({}));
  const linkUpdateMany = jest.fn(() => Promise.resolve({ count: 1 }));
  const tx = {
    $queryRaw: jest.fn(() =>
      Promise.resolve(
        estado.status === null ? [] : [{ status: estado.status }],
      ),
    ),
    admissao: {
      findFirst: jest.fn(() =>
        Promise.resolve({
          id: admissaoId,
          empresaClienteId: empresaId,
          pessoaId,
          cargo: DTO.cargo,
          dataInicio: new Date('2026-12-15T00:00:00.000Z'),
          status: estado.status,
          empresa: { nome: 'Empresa Teste' },
          documentos: estado.documentos,
        }),
      ),
      updateMany: jest.fn(({ data }: { data: { status: string } }) => {
        estado.status = data.status;
        return Promise.resolve({ count: 1 });
      }),
    },
    documentoEnviado: {
      findFirst: jest.fn(
        ({ where }: { where: { id: string; admissaoId: string } }) =>
          Promise.resolve(
            estado.documentos.find(
              (d) => d.id === where.id && d.admissaoId === where.admissaoId,
            ) ?? null,
          ),
      ),
      findMany: jest.fn(() => Promise.resolve(estado.documentos)),
      updateMany: jest.fn(
        ({
          where,
          data,
        }: {
          where: { id: string; status: { in: string[] } };
          data: Partial<DocEstado>;
        }) => {
          const alvo = estado.documentos.find((d) => d.id === where.id);
          if (!alvo || !where.status.in.includes(alvo.status)) {
            return Promise.resolve({ count: 0 });
          }
          Object.assign(alvo, data);
          return Promise.resolve({ count: 1 });
        },
      ),
    },
    linkCandidato: { updateMany: linkUpdateMany },
    auditoria: { create: auditoriaCreate },
  };
  const tenant = {
    run: jest.fn((_esc: string, fn: (t: typeof tx) => Promise<unknown>) =>
      fn(tx),
    ),
  } as unknown as TenantPrismaService;
  const auditoria = new AuditoriaService();
  const pessoas = { ler: jest.fn(() => Promise.resolve(PESSOA_COMPLETA)) };
  const armazenamento: ArmazenamentoDocumento = {
    ler: leitor,
    gravar: jest.fn(),
    apagar: jest.fn(),
  };
  const service = new AdmissoesService(
    tenant,
    auditoria,
    new ModelosService(tenant, auditoria),
    pessoas as unknown as PessoasService,
    new LinkCandidatoService(auditoria),
    armazenamento,
  );
  return { service, estado, auditoriaCreate, linkUpdateMany };
}

describe('AdmissoesService.aprovar', () => {
  it('ultimo obrigatorio aprovado com dados preenchidos: admissao vai a COMPLETA', async () => {
    const { service, estado } = montarConferencia({
      status: 'EM_CONFERENCIA',
      documentos: [
        documento(DOC_RG, 'RG_CNH', 'APROVADO'),
        documento(DOC_CPF, 'CPF', 'ENVIADO'),
      ],
    });
    const detalhe = await service.aprovar(
      escritorioId,
      usuarioId,
      admissaoId,
      DOC_CPF,
    );
    expect(detalhe.status).toBe('COMPLETA');
    expect(estado.status).toBe('COMPLETA');
  });

  it('grava conferidoPor e conferidoEm do usuario autenticado', async () => {
    const { service, estado } = montarConferencia({
      status: 'EM_CONFERENCIA',
      documentos: [documento(DOC_CPF, 'CPF', 'ENVIADO')],
    });
    await service.aprovar(escritorioId, usuarioId, admissaoId, DOC_CPF);
    const doc = estado.documentos[0];
    expect(doc.status).toBe('APROVADO');
    expect(doc.conferidoPor).toBe(usuarioId);
    expect(doc.conferidoEm).toEqual(AGORA);
  });

  it('audita APROVOU na mesma transacao', async () => {
    const { service, auditoriaCreate } = montarConferencia({
      status: 'EM_CONFERENCIA',
      documentos: [documento(DOC_CPF, 'CPF', 'ENVIADO')],
    });
    await service.aprovar(escritorioId, usuarioId, admissaoId, DOC_CPF);
    expect(auditoriaCreate).toHaveBeenCalledWith({
      data: {
        escritorioId,
        usuarioId,
        acao: 'APROVOU',
        alvo: `Admissao:${admissaoId}`,
      },
    });
  });

  it('documento PENDENTE: 409 e nada gravado', async () => {
    const { service, estado, auditoriaCreate } = montarConferencia({
      status: 'AGUARDANDO_CANDIDATO',
      documentos: [documento(DOC_CPF, 'CPF', 'PENDENTE')],
    });
    await expect(
      service.aprovar(escritorioId, usuarioId, admissaoId, DOC_CPF),
    ).rejects.toThrow(
      new ConflictException('documento nao esta para conferir'),
    );
    expect(estado.documentos[0].status).toBe('PENDENTE');
    expect(auditoriaCreate).not.toHaveBeenCalled();
  });

  it('documento ja APROVADO: 409 documento ja aprovado', async () => {
    const { service } = montarConferencia({
      status: 'EM_CONFERENCIA',
      documentos: [
        documento(DOC_CPF, 'CPF', 'APROVADO'),
        documento(DOC_RG, 'RG_CNH', 'ENVIADO'),
      ],
    });
    await expect(
      service.aprovar(escritorioId, usuarioId, admissaoId, DOC_CPF),
    ).rejects.toThrow(new ConflictException('documento ja aprovado'));
  });

  it.each([
    ['COMPLETA', 'APROVADO'],
    ['CANCELADA', 'ENVIADO'],
  ])('admissao %s: 409 admissao fechada', async (status, situacao) => {
    const { service, estado } = montarConferencia({
      status,
      documentos: [documento(DOC_CPF, 'CPF', situacao)],
    });
    await expect(
      service.aprovar(escritorioId, usuarioId, admissaoId, DOC_CPF),
    ).rejects.toThrow(new ConflictException('admissao fechada'));
    expect(estado.documentos[0].status).toBe(situacao);
  });

  it('documento ILEGIVEL: 409 e nada gravado (so ENVIADO se aprova)', async () => {
    const { service, estado, auditoriaCreate } = montarConferencia({
      status: 'AGUARDANDO_CANDIDATO',
      documentos: [documento(DOC_CPF, 'CPF', 'ILEGIVEL')],
    });
    await expect(
      service.aprovar(escritorioId, usuarioId, admissaoId, DOC_CPF),
    ).rejects.toThrow(
      new ConflictException('documento nao esta para conferir'),
    );
    expect(estado.documentos[0].status).toBe('ILEGIVEL');
    expect(auditoriaCreate).not.toHaveBeenCalled();
  });

  it('documento opcional PENDENTE nao impede a COMPLETA', async () => {
    const { service } = montarConferencia({
      status: 'EM_CONFERENCIA',
      documentos: [
        documento(DOC_CPF, 'CPF', 'ENVIADO'),
        documento(randomUUID(), 'FOTO_3X4', 'PENDENTE', false),
      ],
    });
    const detalhe = await service.aprovar(
      escritorioId,
      usuarioId,
      admissaoId,
      DOC_CPF,
    );
    expect(detalhe.status).toBe('COMPLETA');
  });

  it('obrigatorio ainda ENVIADO mantem EM_CONFERENCIA e nao grava status', async () => {
    const { service, estado } = montarConferencia({
      status: 'EM_CONFERENCIA',
      documentos: [
        documento(DOC_CPF, 'CPF', 'ENVIADO'),
        documento(DOC_RG, 'RG_CNH', 'ENVIADO'),
      ],
    });
    const detalhe = await service.aprovar(
      escritorioId,
      usuarioId,
      admissaoId,
      DOC_CPF,
    );
    expect(detalhe.status).toBe('EM_CONFERENCIA');
    expect(estado.status).toBe('EM_CONFERENCIA');
  });

  it('o recibo nao expoe arquivoId, hash de token nem conferidoPor', async () => {
    const { service } = montarConferencia({
      status: 'EM_CONFERENCIA',
      documentos: [documento(DOC_CPF, 'CPF', 'ENVIADO')],
    });
    const detalhe = await service.aprovar(
      escritorioId,
      usuarioId,
      admissaoId,
      DOC_CPF,
    );
    const texto = JSON.stringify(detalhe);
    expect(texto).not.toMatch(/arquivoId|hashToken|conferidoPor|conferidoEm/);
  });

  it('documento de outra admissao: 404', async () => {
    const { service } = montarConferencia({
      status: 'EM_CONFERENCIA',
      documentos: [documento(DOC_CPF, 'CPF', 'ENVIADO')],
    });
    await expect(
      service.aprovar(escritorioId, usuarioId, ADMISSAO_ALHEIA, DOC_CPF),
    ).rejects.toThrow(NotFoundException);
  });
});

describe('AdmissoesService.marcarIlegivel', () => {
  it('APROVADO obrigatorio vira ILEGIVEL e a admissao volta a AGUARDANDO_CANDIDATO', async () => {
    const { service, estado } = montarConferencia({
      status: 'EM_CONFERENCIA',
      documentos: [
        documento(DOC_RG, 'RG_CNH', 'APROVADO'),
        documento(DOC_CPF, 'CPF', 'ENVIADO'),
      ],
    });
    const detalhe = await service.marcarIlegivel(
      escritorioId,
      usuarioId,
      admissaoId,
      DOC_RG,
    );
    expect(detalhe.status).toBe('AGUARDANDO_CANDIDATO');
    expect(estado.documentos[0].status).toBe('ILEGIVEL');
    expect(estado.documentos[0].conferidoPor).toBe(usuarioId);
  });

  it('ENVIADO vira ILEGIVEL e a admissao em EM_CONFERENCIA volta a AGUARDANDO_CANDIDATO', async () => {
    const { service, estado } = montarConferencia({
      status: 'EM_CONFERENCIA',
      documentos: [documento(DOC_CPF, 'CPF', 'ENVIADO')],
    });
    const detalhe = await service.marcarIlegivel(
      escritorioId,
      usuarioId,
      admissaoId,
      DOC_CPF,
    );
    expect(detalhe.status).toBe('AGUARDANDO_CANDIDATO');
    expect(estado.status).toBe('AGUARDANDO_CANDIDATO');
  });

  it('documento ja ILEGIVEL: 409', async () => {
    const { service } = montarConferencia({
      status: 'AGUARDANDO_CANDIDATO',
      documentos: [documento(DOC_CPF, 'CPF', 'ILEGIVEL')],
    });
    await expect(
      service.marcarIlegivel(escritorioId, usuarioId, admissaoId, DOC_CPF),
    ).rejects.toThrow(ConflictException);
  });

  it('admissao CANCELADA: 409 admissao fechada', async () => {
    const { service, estado } = montarConferencia({
      status: 'CANCELADA',
      documentos: [documento(DOC_CPF, 'CPF', 'ENVIADO')],
    });
    await expect(
      service.marcarIlegivel(escritorioId, usuarioId, admissaoId, DOC_CPF),
    ).rejects.toThrow(new ConflictException('admissao fechada'));
    expect(estado.documentos[0].status).toBe('ENVIADO');
  });

  it('audita MARCOU_ILEGIVEL', async () => {
    const { service, auditoriaCreate } = montarConferencia({
      status: 'EM_CONFERENCIA',
      documentos: [documento(DOC_CPF, 'CPF', 'ENVIADO')],
    });
    await service.marcarIlegivel(escritorioId, usuarioId, admissaoId, DOC_CPF);
    expect(auditoriaCreate).toHaveBeenCalledWith({
      data: {
        escritorioId,
        usuarioId,
        acao: 'MARCOU_ILEGIVEL',
        alvo: `Admissao:${admissaoId}`,
      },
    });
  });

  it('documento PENDENTE: 409', async () => {
    const { service } = montarConferencia({
      status: 'AGUARDANDO_CANDIDATO',
      documentos: [documento(DOC_CPF, 'CPF', 'PENDENTE')],
    });
    await expect(
      service.marcarIlegivel(escritorioId, usuarioId, admissaoId, DOC_CPF),
    ).rejects.toThrow(
      new ConflictException('documento nao esta para conferir'),
    );
  });

  it('admissao COMPLETA: 409 admissao fechada, documento intocado', async () => {
    const { service, estado } = montarConferencia({
      status: 'COMPLETA',
      documentos: [documento(DOC_CPF, 'CPF', 'APROVADO')],
    });
    await expect(
      service.marcarIlegivel(escritorioId, usuarioId, admissaoId, DOC_CPF),
    ).rejects.toThrow(new ConflictException('admissao fechada'));
    expect(estado.documentos[0].status).toBe('APROVADO');
  });
});

describe('AdmissoesService.lerArquivo', () => {
  it('documento sem arquivo: 404', async () => {
    const ler = jest.fn();
    const { service } = montarConferencia(
      {
        status: 'AGUARDANDO_CANDIDATO',
        documentos: [documento(DOC_CPF, 'CPF', 'PENDENTE')],
      },
      ler,
    );
    await expect(
      service.lerArquivo(escritorioId, usuarioId, admissaoId, DOC_CPF),
    ).rejects.toThrow(NotFoundException);
    expect(ler).not.toHaveBeenCalled();
  });

  it('devolve os bytes e o mime do documento e audita LEU_DOCUMENTO', async () => {
    const bytes = Buffer.from('%PDF-1.4 conteudo');
    const ler = jest.fn(() => Promise.resolve(bytes));
    const { service, auditoriaCreate } = montarConferencia(
      {
        status: 'EM_CONFERENCIA',
        documentos: [documento(DOC_CPF, 'CPF', 'ENVIADO')],
      },
      ler,
    );
    const lido = await service.lerArquivo(
      escritorioId,
      usuarioId,
      admissaoId,
      DOC_CPF,
    );
    expect(lido).toEqual({ bytes, mime: 'application/pdf' });
    expect(auditoriaCreate).toHaveBeenCalledWith({
      data: {
        escritorioId,
        usuarioId,
        acao: 'LEU_DOCUMENTO',
        alvo: `Admissao:${admissaoId}`,
      },
    });
  });

  it('documento de outra admissao: 404 e nada lido', async () => {
    const ler = jest.fn();
    const { service } = montarConferencia(
      {
        status: 'EM_CONFERENCIA',
        documentos: [documento(DOC_CPF, 'CPF', 'ENVIADO')],
      },
      ler,
    );
    await expect(
      service.lerArquivo(escritorioId, usuarioId, ADMISSAO_ALHEIA, DOC_CPF),
    ).rejects.toThrow(NotFoundException);
    expect(ler).not.toHaveBeenCalled();
  });
});

describe('AdmissoesService.cancelar', () => {
  it('admissao aberta vai a CANCELADA, revoga os links ativos e audita CANCELOU', async () => {
    const { service, estado, linkUpdateMany, auditoriaCreate } =
      montarConferencia({
        status: 'AGUARDANDO_CANDIDATO',
        documentos: [documento(DOC_CPF, 'CPF', 'PENDENTE')],
      });
    const detalhe = await service.cancelar(escritorioId, usuarioId, admissaoId);
    expect(detalhe.status).toBe('CANCELADA');
    expect(estado.status).toBe('CANCELADA');
    expect(linkUpdateMany).toHaveBeenCalledWith({
      where: { admissaoId, escritorioId, revogadoEm: null },
      data: { revogadoEm: AGORA },
    });
    expect(auditoriaCreate).toHaveBeenCalledWith({
      data: {
        escritorioId,
        usuarioId,
        acao: 'CANCELOU',
        alvo: `Admissao:${admissaoId}`,
      },
    });
  });

  it.each(['COMPLETA', 'CANCELADA'])(
    'admissao %s: 409 admissao fechada e nenhum link revogado',
    async (status) => {
      const { service, linkUpdateMany } = montarConferencia({
        status,
        documentos: [documento(DOC_CPF, 'CPF', 'APROVADO')],
      });
      await expect(
        service.cancelar(escritorioId, usuarioId, admissaoId),
      ).rejects.toThrow(new ConflictException('admissao fechada'));
      expect(linkUpdateMany).not.toHaveBeenCalled();
    },
  );
});
