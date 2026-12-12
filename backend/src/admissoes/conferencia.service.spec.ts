import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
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
import { ConferenciaService } from './conferencia.service';

const escritorioId = randomUUID();
const usuarioId = randomUUID();
const empresaId = randomUUID();
const pessoaId = randomUUID();
const admissaoId = randomUUID();
const AGORA = new Date('2026-12-01T12:00:00.000Z');
const ENVIO_PADRAO = new Date('2026-12-01T12:00:00.000Z');
const DTO = {
  empresaClienteId: empresaId,
  pessoaId,
  cargo: 'Auxiliar administrativo',
  dataInicio: '2026-12-15',
};

beforeEach(() => {
  jest.useFakeTimers().setSystemTime(AGORA);
});

afterEach(() => {
  jest.useRealTimers();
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
  enviadoEm: Date | null;
  validade: Date | null;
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
    enviadoEm: enviado ? ENVIO_PADRAO : null,
    validade: null,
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
          exportadoEm: null,
          _count: { links: 1 },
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
          where: { id: string; status: string | { in: string[] } };
          data: Partial<DocEstado>;
        }) => {
          const alvo = estado.documentos.find((d) => d.id === where.id);
          const origens =
            typeof where.status === 'string' ? [where.status] : where.status.in;
          if (!alvo || !origens.includes(alvo.status)) {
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
  const links = new LinkCandidatoService(auditoria);
  const admissoes = new AdmissoesService(
    tenant,
    auditoria,
    new ModelosService(tenant, auditoria),
    pessoas as unknown as PessoasService,
    links,
  );
  const service = new ConferenciaService(
    tenant,
    auditoria,
    pessoas as unknown as PessoasService,
    links,
    admissoes,
    armazenamento,
  );
  return { service, estado, auditoriaCreate, linkUpdateMany, tx };
}

describe('ConferenciaService.aprovar', () => {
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

  it('o recibo de aprovar traz linksGerados e exportadoEm nulo', async () => {
    const { service } = montarConferencia({
      status: 'EM_CONFERENCIA',
      documentos: [documento(DOC_CPF, 'CPF', 'ENVIADO')],
    });
    const recibo = await service.aprovar(
      escritorioId,
      usuarioId,
      admissaoId,
      DOC_CPF,
    );
    expect(recibo.linksGerados).toBe(1);
    expect(recibo.exportadoEm).toBeNull();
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

  // A trava da admissao vem antes da leitura do documento: fechada + documento
  // inexistente e 409 admissao fechada, nunca 404 (a ordem das guardas e contrato).
  it.each(['COMPLETA', 'EXPORTADA', 'CANCELADA'])(
    'admissao %s com documento inexistente: 409 admissao fechada, nao 404',
    async (status) => {
      const { service } = montarConferencia({
        status,
        documentos: [documento(DOC_CPF, 'CPF', 'ENVIADO')],
      });
      await expect(
        service.aprovar(escritorioId, usuarioId, admissaoId, randomUUID()),
      ).rejects.toThrow(new ConflictException('admissao fechada'));
    },
  );

  // O count !== 1 e defesa extra: o lock ja impede a corrida, mas se o updateMany
  // devolver 0 mesmo com o documento na origem, o resultado e 409 e nada de auditoria.
  it('updateMany devolvendo 0 com documento na origem: 409 e nada auditado', async () => {
    const { service, auditoriaCreate, tx } = montarConferencia({
      status: 'EM_CONFERENCIA',
      documentos: [documento(DOC_CPF, 'CPF', 'ENVIADO')],
    });
    tx.documentoEnviado.updateMany.mockResolvedValueOnce({ count: 0 });
    await expect(
      service.aprovar(escritorioId, usuarioId, admissaoId, DOC_CPF),
    ).rejects.toThrow(
      new ConflictException('documento nao esta para conferir'),
    );
    expect(auditoriaCreate).not.toHaveBeenCalled();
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

describe('ConferenciaService.marcarIlegivel', () => {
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

describe('ConferenciaService.lerArquivo', () => {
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

  // Arquivo perdido no armazenamento (linha com mime preenchido e leitura nula):
  // o mesmo 404 da ausencia, sem auditar leitura que nao aconteceu.
  it('armazenamento devolve nulo com mime preenchido: 404 e nada auditado', async () => {
    const ler = jest.fn(() => Promise.resolve(null as unknown as Buffer));
    const { service, auditoriaCreate } = montarConferencia(
      {
        status: 'EM_CONFERENCIA',
        documentos: [documento(DOC_CPF, 'CPF', 'ENVIADO')],
      },
      ler,
    );
    await expect(
      service.lerArquivo(escritorioId, usuarioId, admissaoId, DOC_CPF),
    ).rejects.toThrow(NotFoundException);
    expect(auditoriaCreate).not.toHaveBeenCalled();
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

describe('ConferenciaService.cancelar', () => {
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

  it.each(['COMPLETA', 'EXPORTADA', 'CANCELADA'])(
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

describe('ConferenciaService: validade do documento', () => {
  it('trava a admissao com FOR NO KEY UPDATE antes de ler o documento', async () => {
    const { service, tx } = montarConferencia({
      status: 'EM_CONFERENCIA',
      documentos: [documento(DOC_CPF, 'CPF', 'ENVIADO')],
    });
    await service.aprovar(
      escritorioId,
      usuarioId,
      admissaoId,
      DOC_CPF,
      '2027-06-30',
    );
    const chamadas = tx.$queryRaw.mock.calls as unknown as Array<
      [TemplateStringsArray]
    >;
    expect(chamadas[0][0].join(' ')).toContain('FOR NO KEY UPDATE');
  });

  const comDocumento = (doc: DocEstado) =>
    montarConferencia({ status: 'EM_CONFERENCIA', documentos: [doc] });
  const doDocumento = (estado: EstadoConferencia) =>
    estado.documentos.find((d) => d.id === DOC_CPF) as DocEstado;

  it('aprovar com validade grava o dia civil e o recibo traz a validade relida', async () => {
    const { service, estado } = comDocumento(
      documento(DOC_CPF, 'CPF', 'ENVIADO'),
    );
    const recibo = await service.aprovar(
      escritorioId,
      usuarioId,
      admissaoId,
      DOC_CPF,
      '2027-06-30',
    );
    expect(doDocumento(estado).validade).toEqual(
      new Date('2027-06-30T00:00:00.000Z'),
    );
    expect(recibo.documentos.find((d) => d.id === DOC_CPF)?.validade).toBe(
      '2027-06-30',
    );
  });

  it('validade null limpa a validade gravada', async () => {
    const doc = {
      ...documento(DOC_CPF, 'CPF', 'ENVIADO'),
      validade: new Date('2027-06-30T00:00:00.000Z'),
    };
    const { service, estado } = comDocumento(doc);
    const recibo = await service.aprovar(
      escritorioId,
      usuarioId,
      admissaoId,
      DOC_CPF,
      null,
    );
    expect(doDocumento(estado).validade).toBeNull();
    expect(
      recibo.documentos.find((d) => d.id === DOC_CPF)?.validade,
    ).toBeNull();
  });

  it('sem validade no corpo a validade gravada nao muda', async () => {
    const doc = {
      ...documento(DOC_CPF, 'CPF', 'ENVIADO'),
      validade: new Date('2027-06-30T00:00:00.000Z'),
    };
    const { service, estado } = comDocumento(doc);
    await service.aprovar(escritorioId, usuarioId, admissaoId, DOC_CPF);
    expect(doDocumento(estado).validade).toEqual(
      new Date('2027-06-30T00:00:00.000Z'),
    );
  });

  it('documento sem arquivo (PENDENTE) com validade: 422 e nada gravado', async () => {
    const { service, estado } = comDocumento(
      documento(DOC_CPF, 'CPF', 'PENDENTE'),
    );
    await expect(
      service.aprovar(
        escritorioId,
        usuarioId,
        admissaoId,
        DOC_CPF,
        '2027-06-30',
      ),
    ).rejects.toThrow(UnprocessableEntityException);
    expect(doDocumento(estado).status).toBe('PENDENTE');
    expect(doDocumento(estado).validade).toBeNull();
  });

  it('validade anterior ao envio: 400 e nada gravado', async () => {
    const { service, estado } = comDocumento(
      documento(DOC_CPF, 'CPF', 'ENVIADO'),
    );
    await expect(
      service.aprovar(
        escritorioId,
        usuarioId,
        admissaoId,
        DOC_CPF,
        '2026-11-30',
      ),
    ).rejects.toThrow(BadRequestException);
    expect(doDocumento(estado).status).toBe('ENVIADO');
    expect(doDocumento(estado).validade).toBeNull();
  });

  it('validade alem de 20 anos: 400', async () => {
    const { service } = comDocumento(documento(DOC_CPF, 'CPF', 'ENVIADO'));
    await expect(
      service.aprovar(
        escritorioId,
        usuarioId,
        admissaoId,
        DOC_CPF,
        '2046-12-02',
      ),
    ).rejects.toThrow('validade alem de 20 anos');
  });

  it('grava ALTEROU em Admissao quando a validade muda, sem valor de campo na trilha', async () => {
    const { service, auditoriaCreate } = comDocumento(
      documento(DOC_CPF, 'CPF', 'ENVIADO'),
    );
    await service.aprovar(
      escritorioId,
      usuarioId,
      admissaoId,
      DOC_CPF,
      '2027-06-30',
    );
    const gravados = (
      auditoriaCreate.mock.calls as unknown as Array<[{ data: unknown }]>
    ).map((c) => c[0].data);
    expect(gravados).toContainEqual(
      expect.objectContaining({
        acao: 'ALTEROU',
        alvo: `Admissao:${admissaoId}`,
      }),
    );
    expect(JSON.stringify(gravados)).not.toContain('2027-06-30');
  });
});

describe('ConferenciaService.definirValidade (rota propria)', () => {
  const OBRIGATORIOS_APROVADOS: DocEstado[] = [
    documento(DOC_CPF, 'CPF', 'APROVADO'),
    documento(DOC_RG, 'RG_CNH', 'APROVADO'),
    documento(randomUUID(), 'COMPROVANTE_RESIDENCIA', 'APROVADO'),
    documento(randomUUID(), 'CTPS', 'APROVADO'),
    documento(randomUUID(), 'CERTIDAO', 'APROVADO'),
  ];

  it('trava a admissao com FOR NO KEY UPDATE antes de ler o documento', async () => {
    const { service, tx } = montarConferencia({
      status: 'COMPLETA',
      documentos: [documento(DOC_CPF, 'CPF', 'APROVADO')],
    });
    await service.definirValidade(
      escritorioId,
      usuarioId,
      admissaoId,
      DOC_CPF,
      '2027-06-30',
    );
    const chamadas = tx.$queryRaw.mock.calls as unknown as Array<
      [TemplateStringsArray]
    >;
    expect(chamadas[0][0].join(' ')).toContain('FOR NO KEY UPDATE');
  });

  it('admissao CANCELADA = 409 "admissao cancelada", sem gravar', async () => {
    const { service, estado, auditoriaCreate } = montarConferencia({
      status: 'CANCELADA',
      documentos: [documento(DOC_CPF, 'CPF', 'APROVADO')],
    });
    await expect(
      service.definirValidade(
        escritorioId,
        usuarioId,
        admissaoId,
        DOC_CPF,
        '2027-06-30',
      ),
    ).rejects.toThrow(new ConflictException('admissao cancelada'));
    expect(estado.documentos[0].validade).toBeNull();
    expect(auditoriaCreate).not.toHaveBeenCalled();
  });

  it('nao muda o status da admissao, mesmo com todos os obrigatorios aprovados (sem recalcularEstado)', async () => {
    const { service, estado } = montarConferencia({
      status: 'EM_CONFERENCIA',
      documentos: OBRIGATORIOS_APROVADOS,
    });
    await service.definirValidade(
      escritorioId,
      usuarioId,
      admissaoId,
      DOC_CPF,
      '2027-06-30',
    );
    expect(estado.status).toBe('EM_CONFERENCIA');
  });

  it('nao altera conferidoPor nem conferidoEm do documento', async () => {
    const doc = {
      ...documento(DOC_CPF, 'CPF', 'APROVADO'),
      conferidoPor: 'outro',
      conferidoEm: ENVIO_PADRAO,
    };
    const { service, estado } = montarConferencia({
      status: 'COMPLETA',
      documentos: [doc],
    });
    await service.definirValidade(
      escritorioId,
      usuarioId,
      admissaoId,
      DOC_CPF,
      '2027-06-30',
    );
    expect(estado.documentos[0].conferidoPor).toBe('outro');
    expect(estado.documentos[0].conferidoEm).toEqual(ENVIO_PADRAO);
  });
});

describe('ConferenciaService.definirValidade: escopo do UPDATE', () => {
  it('o UPDATE da validade filtra por escritorioId (alem da RLS)', async () => {
    const { service, tx } = montarConferencia({
      status: 'COMPLETA',
      documentos: [documento(DOC_CPF, 'CPF', 'APROVADO')],
    });
    await service.definirValidade(
      escritorioId,
      usuarioId,
      admissaoId,
      DOC_CPF,
      '2027-06-30',
    );
    const args = tx.documentoEnviado.updateMany.mock.calls[0] as unknown as [
      { where: { escritorioId: string } },
    ];
    expect(args[0].where.escritorioId).toBe(escritorioId);
  });
});
