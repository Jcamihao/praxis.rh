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
import type { MensagensService } from '../mensageria/mensagens.service';
import { ASSUNTO_LEMBRETE, ASSUNTO_LINK } from './email-admissao';
import type { Prisma } from '@prisma/client';
import { AdmissoesService } from './admissoes.service';
import { BuscarAdmissoesDto } from './dto';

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
  configLembrete?: { ativo: boolean; repetirACadaDias: number } | null;
  mensagemDoDia?: unknown;
  ultimoLembrete?: { enviadoEm: Date } | null;
  admissaoLembrete?: {
    cargo: string;
    pessoa: { id: string; nome: string; email: string | null };
  } | null;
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
  const pessoaUpdate = jest.fn(() => Promise.resolve({ nome: 'Maria Teste' }));
  const configLembrete =
    opcoes.configLembrete === undefined
      ? { ativo: true, repetirACadaDias: 3 }
      : opcoes.configLembrete;
  const admissaoLembrete =
    opcoes.admissaoLembrete === undefined
      ? {
          cargo: 'Auxiliar administrativo',
          pessoa: {
            id: pessoaId,
            nome: 'Maria Teste',
            email: 'candidata@teste.com',
          },
        }
      : opcoes.admissaoLembrete;
  const tx = {
    empresaCliente: {
      findFirst: jest.fn(() => Promise.resolve(empresaAchada)),
    },
    pessoa: {
      findFirst: jest.fn(() => Promise.resolve(pessoaAchada)),
      update: pessoaUpdate,
    },
    modeloDocumentos: {
      findFirst: jest.fn(() =>
        Promise.resolve({ id: randomUUID(), itens: ITENS }),
      ),
    },
    admissao: {
      create: admissaoCreate,
      findUnique: jest.fn(() => Promise.resolve(admissaoLembrete)),
    },
    documentoEnviado: {
      createMany: documentoCreateMany,
      count: jest.fn(() => Promise.resolve(2)),
    },
    configLembreteAdmissao: {
      findUnique: jest.fn(() => Promise.resolve(configLembrete)),
    },
    mensagemEmail: {
      findFirst: jest.fn(() => Promise.resolve(opcoes.mensagemDoDia ?? null)),
    },
    lembreteAdmissaoEnviado: {
      findFirst: jest.fn(() => Promise.resolve(opcoes.ultimoLembrete ?? null)),
      create: jest.fn(() => Promise.resolve({})),
    },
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
  type EstadoFila = 'FILA' | 'ENVIADA' | 'FALHA';
  const mensagens = {
    encaminhar: jest.fn<
      Promise<{ id: string; estado: EstadoFila }>,
      [string, string | null, Record<string, unknown>]
    >(() => Promise.resolve({ id: 'msg-1', estado: 'FILA' })),
  };
  // nome cifrado e opaco no teste: o fake so passa o valor adiante (a cifra real e testada
  // na suite de pessoas).
  const pessoas = {
    decifrarNome: (_e: string, _p: string, valor: string) => valor,
    cifrarEmail: (_e: string, _p: string, valor: string) => `cifrado:${valor}`,
    lerEmail: (_e: string, _p: string, valor: string | null) =>
      valor === null || valor.includes('@')
        ? valor
        : valor.replace('cifrado:', ''),
  };
  const service = new AdmissoesService(
    tenant,
    auditoria,
    new ModelosService(tenant, auditoria),
    pessoas as unknown as PessoasService,
    links,
    mensagens as unknown as MensagensService,
  );
  return {
    service,
    run,
    tx,
    admissaoCreate,
    documentoCreateMany,
    auditoriaCreate,
    linksCriar,
    mensagens,
    pessoaUpdate,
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
      emailLink: 'SEM_EMAIL',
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

type Encaminhada = {
  escritorioId: string;
  usuarioId: string | null;
  msg: Record<string, unknown>;
};
function encaminhadas(mensagens: {
  encaminhar: {
    mock: {
      calls: Array<[string, string | null, Record<string, unknown>]>;
    };
  };
}): Encaminhada[] {
  return mensagens.encaminhar.mock.calls.map(([esc, usr, msg]) => ({
    escritorioId: esc,
    usuarioId: usr,
    msg,
  }));
}
const URL_LINK = `http://localhost:4200/admissao/${'a'.repeat(43)}`;

describe('AdmissoesService.criar com email do candidato', () => {
  it('salva o email normalizado na Pessoa e enfileira o link sem esperar o envio', async () => {
    const { service, mensagens, pessoaUpdate } = montar();
    const criada = await service.criar(escritorioId, usuarioId, {
      ...DTO,
      email: ' Candidata@Teste.COM ',
    });
    expect(pessoaUpdate).toHaveBeenCalledWith({
      where: { id: pessoaId },
      data: { email: 'cifrado:candidata@teste.com' },
      select: { nome: true },
    });
    const enviadas = encaminhadas(mensagens);
    expect(enviadas).toHaveLength(1);
    expect(enviadas[0].escritorioId).toBe(escritorioId);
    expect(enviadas[0].usuarioId).toBe(usuarioId);
    expect(enviadas[0].msg).toMatchObject({
      origem: 'ADMISSAO_LINK',
      destinatario: 'candidata@teste.com',
      assunto: ASSUNTO_LINK,
      aguardar: false,
    });
    expect(String(enviadas[0].msg.corpo)).toContain(URL_LINK);
    expect(String(enviadas[0].msg.corpo)).toContain('Maria Teste');
    expect(criada.emailLink).toBe('FILA');
  });

  it('sem email: SEM_EMAIL e nada e enfileirado', async () => {
    const { service, mensagens, pessoaUpdate } = montar();
    const criada = await service.criar(escritorioId, usuarioId, DTO);
    expect(criada.emailLink).toBe('SEM_EMAIL');
    expect(pessoaUpdate).not.toHaveBeenCalled();
    expect(mensagens.encaminhar).not.toHaveBeenCalled();
  });

  it('falha no encaminhamento nao quebra a criacao: emailLink FALHA', async () => {
    const { service, mensagens } = montar();
    mensagens.encaminhar.mockRejectedValue(new Error('outbox fora do ar'));
    const criada = await service.criar(escritorioId, usuarioId, {
      ...DTO,
      email: 'candidata@teste.com',
    });
    expect(criada.emailLink).toBe('FALHA');
  });
});

describe('AdmissoesService.novoLink com enviarEmail', () => {
  it('enviarEmail: manda o link novo esperando o resultado (ENVIADO)', async () => {
    const { service, mensagens } = montar({ statusAtual: 'EM_CONFERENCIA' });
    mensagens.encaminhar.mockResolvedValue({
      id: 'msg-1',
      estado: 'ENVIADA' as const,
    });
    const link = await service.novoLink(escritorioId, usuarioId, admissaoId, {
      enviarEmail: true,
    });
    const enviadas = encaminhadas(mensagens);
    expect(enviadas).toHaveLength(1);
    expect(enviadas[0].msg).toMatchObject({
      origem: 'ADMISSAO_LINK',
      destinatario: 'candidata@teste.com',
      assunto: ASSUNTO_LINK,
      aguardar: true,
    });
    expect(String(enviadas[0].msg.corpo)).toContain(URL_LINK);
    expect(link.token).toHaveLength(43);
    expect(link.emailLink).toBe('ENVIADO');
  });

  it('sem enviarEmail: nenhum email sai e emailLink fica ausente', async () => {
    const { service, mensagens } = montar({ statusAtual: 'EM_CONFERENCIA' });
    const link = await service.novoLink(escritorioId, usuarioId, admissaoId);
    expect(mensagens.encaminhar).not.toHaveBeenCalled();
    expect(link).not.toHaveProperty('emailLink');
  });

  it('enviarEmail sem email na pessoa: SEM_EMAIL', async () => {
    const { service, mensagens } = montar({
      statusAtual: 'EM_CONFERENCIA',
      admissaoLembrete: {
        cargo: 'Auxiliar',
        pessoa: { id: pessoaId, nome: 'Maria Teste', email: null },
      },
    });
    const link = await service.novoLink(escritorioId, usuarioId, admissaoId, {
      enviarEmail: true,
    });
    expect(link.emailLink).toBe('SEM_EMAIL');
    expect(mensagens.encaminhar).not.toHaveBeenCalled();
  });
});

describe('AdmissoesService.lembrar', () => {
  it('lembrete com pendencias: envia hoje, grava historico ENVIADO', async () => {
    const { service, mensagens, linksCriar, tx } = montar();
    mensagens.encaminhar.mockResolvedValue({
      id: 'msg-1',
      estado: 'ENVIADA' as const,
    });
    const saida = await service.lembrar(escritorioId, usuarioId, admissaoId);
    expect(saida).toEqual({ email: 'ENVIADO' });
    expect(linksCriar).toHaveBeenCalled();
    const enviadas = encaminhadas(mensagens);
    expect(enviadas).toHaveLength(1);
    expect(enviadas[0].msg).toMatchObject({
      origem: 'LEMBRETE_ADMISSAO',
      destinatario: 'candidata@teste.com',
      assunto: ASSUNTO_LEMBRETE,
      referenciaId: admissaoId,
      diaChave: '2026-12-01',
      aguardar: true,
    });
    expect(String(enviadas[0].msg.corpo)).toContain('faltam 2 documento');
    expect(String(enviadas[0].msg.corpo)).toContain(URL_LINK);
    expect(tx.lembreteAdmissaoEnviado.create).toHaveBeenCalledWith({
      data: {
        escritorioId,
        admissaoId,
        descricao: 'lembrete de documentos pendentes',
        canal: 'EMAIL',
        resultado: 'ENVIADO',
      },
    });
  });

  it('transporte devolve FALHA: historico e resposta FALHA', async () => {
    const { service, mensagens, tx } = montar();
    mensagens.encaminhar.mockResolvedValue({
      id: 'msg-1',
      estado: 'FALHA' as const,
    });
    const saida = await service.lembrar(escritorioId, usuarioId, admissaoId);
    expect(saida).toEqual({ email: 'FALHA' });
    expect(tx.lembreteAdmissaoEnviado.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ resultado: 'FALHA' }) as unknown,
    });
  });

  it.each([
    ['ausente', null],
    ['inativa', { ativo: false, repetirACadaDias: 3 }],
  ])('config de lembrete %s: 422 e nada e enviado', async (_nome, config) => {
    const { service, mensagens } = montar({ configLembrete: config });
    await expect(
      service.lembrar(escritorioId, usuarioId, admissaoId),
    ).rejects.toThrow(/lembretes desativados/);
    expect(mensagens.encaminhar).not.toHaveBeenCalled();
  });

  it('pessoa sem email: SEM_EMAIL, nada enviado, nenhum historico', async () => {
    const { service, mensagens, tx } = montar({
      admissaoLembrete: {
        cargo: 'Auxiliar',
        pessoa: { id: pessoaId, nome: 'Maria Teste', email: null },
      },
    });
    const saida = await service.lembrar(escritorioId, usuarioId, admissaoId);
    expect(saida).toEqual({ email: 'SEM_EMAIL' });
    expect(mensagens.encaminhar).not.toHaveBeenCalled();
    expect(tx.lembreteAdmissaoEnviado.create).not.toHaveBeenCalled();
  });

  it('lembrete ja enviado hoje: JA_ENVIADO_HOJE sem link novo nem reenvio', async () => {
    const { service, mensagens, linksCriar } = montar({
      mensagemDoDia: { id: 'msg-antiga' },
    });
    const saida = await service.lembrar(escritorioId, usuarioId, admissaoId);
    expect(saida).toEqual({ email: 'JA_ENVIADO_HOJE' });
    expect(mensagens.encaminhar).not.toHaveBeenCalled();
    expect(linksCriar).not.toHaveBeenCalled();
  });

  it('intervalo repetirACadaDias nao cumprido: 422', async () => {
    const { service, mensagens } = montar({
      ultimoLembrete: { enviadoEm: new Date('2026-11-30T10:00:00.000Z') },
    });
    await expect(
      service.lembrar(escritorioId, usuarioId, admissaoId),
    ).rejects.toThrow(/intervalo entre lembretes/);
    expect(mensagens.encaminhar).not.toHaveBeenCalled();
  });

  it('intervalo cumprido (ultimo lembrete ha 3 dias): deixa enviar', async () => {
    const { service, mensagens } = montar({
      ultimoLembrete: { enviadoEm: new Date('2026-11-28T10:00:00.000Z') },
    });
    const saida = await service.lembrar(escritorioId, usuarioId, admissaoId);
    expect(saida).toEqual({ email: 'FILA' });
    expect(mensagens.encaminhar).toHaveBeenCalled();
  });

  it('admissao finalizada: 409', async () => {
    const { service } = montar({ statusAtual: 'COMPLETA' });
    await expect(
      service.lembrar(escritorioId, usuarioId, admissaoId),
    ).rejects.toThrow(ConflictException);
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
      {} as MensagensService,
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

describe('AdmissoesService.buscar', () => {
  type LinhaBusca = {
    id: string;
    cargo: string;
    dataInicio: Date;
    status: string;
    pessoaId: string;
    empresa: { nome: string };
    documentos: { obrigatorio: boolean; status: string }[];
  };

  const ESC = '6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b';

  function linha(
    id: string,
    pessoaId: string,
    empresa: string,
    status = 'AGUARDANDO_CANDIDATO',
  ): LinhaBusca {
    return {
      id,
      cargo: 'Auxiliar',
      dataInicio: new Date('2026-12-15T00:00:00Z'),
      status,
      pessoaId,
      empresa: { nome: empresa },
      documentos: [],
    };
  }

  function consulta(valores: Partial<BuscarAdmissoesDto>): BuscarAdmissoesDto {
    return Object.assign(new BuscarAdmissoesDto(), {
      termo: '',
      limite: 20,
      pagina: 1,
      ...valores,
    });
  }

  function montarBusca(linhas: LinhaBusca[], nomes: Record<string, string>) {
    const findMany = jest.fn(() => Promise.resolve(linhas));
    const tx = { admissao: { findMany } };
    const run = jest.fn(
      (_esc: string, fn: (t: typeof tx) => Promise<unknown>) => fn(tx),
    );
    const tenant = { run } as unknown as TenantPrismaService;
    const lerNomes = jest.fn((_tx: unknown, _esc: string, ids: string[]) =>
      Promise.resolve(new Map(ids.map((id) => [id, nomes[id]]))),
    );
    const ler = jest.fn();
    const pessoas = { lerNomes, ler } as unknown as PessoasService;
    const service = new AdmissoesService(
      tenant,
      {} as AuditoriaService,
      {} as ModelosService,
      pessoas,
      {} as LinkCandidatoService,
    );
    return { service, findMany, lerNomes, ler };
  }

  const nomes = { p1: 'José', p2: 'Maria', p3: 'José da Silva' };
  const linhas = [
    linha('a', 'p1', 'Acme'),
    linha('b', 'p2', 'Acme'),
    linha('c', 'p3', 'Beta'),
  ];

  it('filtra pelo nome, pagina o filtrado e conta o total filtrado', async () => {
    const { service } = montarBusca(linhas, nomes);
    const resultado = await service.buscar(
      ESC,
      consulta({ termo: 'jose', limite: 1, pagina: 2 }),
    );
    expect(resultado.itens.map((i) => i.id)).toEqual(['c']);
    expect(resultado.itens[0].pessoaNome).toBe('José da Silva');
    expect(resultado.total).toBe(2);
  });

  it('respeita o status: so admissoes com o status pedido entram na leitura', async () => {
    const { service, findMany } = montarBusca(linhas, nomes);
    await service.buscar(ESC, consulta({ status: 'COMPLETA' }));
    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { escritorioId: ESC, status: 'COMPLETA' },
      }),
    );
  });

  it('o where sempre carrega o escritorio do token', async () => {
    const { service, findMany } = montarBusca(linhas, nomes);
    await service.buscar(ESC, consulta({ termo: 'acme' }));
    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { escritorioId: ESC } }),
    );
  });

  it('le no maximo TETO_BUSCA (500) linhas por padrao, as mais recentes', async () => {
    const { service, findMany } = montarBusca(linhas, nomes);
    await service.buscar(ESC, consulta({}));
    expect(findMany).toHaveBeenLastCalledWith(
      expect.objectContaining({ take: 500 }),
    );
  });

  it('limitado e verdadeiro so quando a leitura bate o teto injetado', async () => {
    const cheio = montarBusca(linhas, nomes);
    expect((await cheio.service.buscar(ESC, consulta({}), 3)).limitado).toBe(
      true,
    );
    const sobra = montarBusca(linhas, nomes);
    expect((await sobra.service.buscar(ESC, consulta({}), 4)).limitado).toBe(
      false,
    );
  });

  it('termo vazio devolve tudo que a leitura trouxe, paginado', async () => {
    const { service } = montarBusca(linhas, nomes);
    const resultado = await service.buscar(
      ESC,
      consulta({ termo: '  ', limite: 2, pagina: 1 }),
    );
    expect(resultado.itens.map((i) => i.id)).toEqual(['a', 'b']);
    expect(resultado.total).toBe(3);
    expect(resultado.limitado).toBe(false);
  });

  it('resolve os nomes em uma so chamada, sem ler pessoa por pessoa', async () => {
    const { service, lerNomes, ler } = montarBusca(linhas, nomes);
    await service.buscar(ESC, consulta({}));
    expect(lerNomes).toHaveBeenCalledTimes(1);
    expect(lerNomes.mock.calls[0][2]).toEqual(['p1', 'p2', 'p3']);
    expect(ler).not.toHaveBeenCalled();
  });

  it('pagina 2 de um filtro com 3 achados: itens da pagina e total do filtrado', async () => {
    const dados = [
      linha('a', 'p1', 'Acme'),
      linha('b', 'p2', 'Beta'),
      linha('c', 'p3', 'Acme'),
      linha('d', 'p4', 'Acme'),
      linha('e', 'p5', 'Beta'),
    ];
    const nomesMais = { ...nomes, p4: 'João', p5: 'Pedro' };
    const { service } = montarBusca(dados, nomesMais);
    const resultado = await service.buscar(
      ESC,
      consulta({ termo: 'acme', limite: 2, pagina: 2 }),
    );
    expect(resultado.itens.map((i) => i.id)).toEqual(['d']);
    expect(resultado.total).toBe(3);
  });

  it('le em ordem criadoEm desc com desempate por id desc', async () => {
    const { service, findMany } = montarBusca(linhas, nomes);
    await service.buscar(ESC, consulta({}));
    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        orderBy: [{ criadoEm: 'desc' }, { id: 'desc' }],
      }),
    );
  });

  it('take e o teto injetado, nao um valor fixo', async () => {
    const { service, findMany } = montarBusca(linhas, nomes);
    await service.buscar(ESC, consulta({}), 3);
    expect(findMany).toHaveBeenLastCalledWith(
      expect.objectContaining({ take: 3 }),
    );
  });
});
