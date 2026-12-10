import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { AuditoriaService } from '../auditoria/auditoria.service';
import { CriptografiaService } from '../criptografia/criptografia.service';
import { TenantPrismaService } from '../prisma/tenant-prisma.service';
import { LembretesService } from './lembretes.service';

// Chave de teste fora da lista de segredos conhecidos (mesma do pessoas.service.spec).
const CHAVE =
  '9a3f51c07e2b48d6a1f0e93c5b7d2a846c1e0f9d3b5a7c28e4f16d0b9a3c5e72';
const ESC = '6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b';
const OUTRO = '0b1c2d3e-4f50-4a6b-8c7d-9e0f1a2b3c4d';
const ADMIN = {
  escritorioId: ESC,
  usuarioId: randomUUID(),
  papel: 'ADMIN' as const,
};
const ANALISTA_DONO = {
  escritorioId: ESC,
  usuarioId: randomUUID(),
  papel: 'ANALISTA' as const,
};
const ANALISTA_OUTRO = {
  escritorioId: ESC,
  usuarioId: randomUUID(),
  papel: 'ANALISTA' as const,
};

type Linha = {
  id: string;
  escritorioId: string;
  titulo: string;
  venceEm: Date;
  admissaoId: string | null;
  criadoPorId: string;
  criadoEm: Date;
  concluidoEm: Date | null;
  concluidoPorId: string | null;
};

// Filtro com os operadores que o service usa (valor, null, not, lt, lte, gt, equals).
function casa(linha: Record<string, unknown>, where: Record<string, unknown>) {
  return Object.entries(where).every(([campo, cond]) => {
    const valor = linha[campo];
    if (cond === null) return valor === null;
    if (cond instanceof Date)
      return (valor as Date).getTime() === cond.getTime();
    if (typeof cond !== 'object') return valor === cond;
    const c = cond as Record<string, unknown>;
    return Object.entries(c).every(([op, v]) => {
      if (op === 'not') return v === null ? valor !== null : valor !== v;
      if (op === 'lt') return (valor as Date) < (v as Date);
      if (op === 'lte') return (valor as Date) <= (v as Date);
      if (op === 'gt') return (valor as Date) > (v as Date);
      return false;
    });
  });
}

// tx falso: tabelas em memoria. Honra o where como recebido (escritorioId de fora = vaza, teste cai).
function montarTx() {
  const lembretes: Linha[] = [];
  const admissoes: { id: string; escritorioId: string }[] = [];
  const auditorias: { acao: string; alvo: string }[] = [];
  const lembrete = {
    create: jest.fn(({ data }: { data: Partial<Linha> }) => {
      const linha: Linha = {
        admissaoId: null,
        concluidoEm: null,
        concluidoPorId: null,
        criadoEm: new Date(),
        ...data,
      } as Linha;
      lembretes.push(linha);
      return Promise.resolve({ ...linha });
    }),
    findFirst: ({ where }: { where: Record<string, unknown> }) => {
      const achado = lembretes.find((l) => casa(l, where));
      return Promise.resolve(achado ? { ...achado } : null);
    },
    findMany: ({
      where,
      orderBy,
    }: {
      where: Record<string, unknown>;
      orderBy: Record<string, string>[];
    }) => {
      const achados = lembretes
        .filter((l) => casa(l, where))
        .map((l) => ({ ...l }));
      achados.sort((a, b) => {
        for (const critério of orderBy) {
          const [campo, sentido] = Object.entries(critério)[0];
          const va = a[campo as keyof Linha] as unknown;
          const vb = b[campo as keyof Linha] as unknown;
          const x = va instanceof Date ? va.getTime() : va;
          const y = vb instanceof Date ? vb.getTime() : vb;
          if (x === y || (x == null && y == null)) continue;
          if (x == null) return 1;
          if (y == null) return -1;
          const cmp = (x as number | string) < (y as number | string) ? -1 : 1;
          return sentido === 'desc' ? -cmp : cmp;
        }
        return 0;
      });
      return Promise.resolve(achados);
    },
    count: ({ where }: { where: Record<string, unknown> }) =>
      Promise.resolve(lembretes.filter((l) => casa(l, where)).length),
    updateMany: ({
      where,
      data,
    }: {
      where: Record<string, unknown>;
      data: Partial<Linha>;
    }) => {
      const alvos = lembretes.filter((l) => casa(l, where));
      alvos.forEach((l) => Object.assign(l, data));
      return Promise.resolve({ count: alvos.length });
    },
    deleteMany: ({ where }: { where: Record<string, unknown> }) => {
      const alvos = lembretes.filter((l) => casa(l, where));
      alvos.forEach((l) => lembretes.splice(lembretes.indexOf(l), 1));
      return Promise.resolve({ count: alvos.length });
    },
  };
  const admissao = {
    findFirst: ({ where }: { where: Record<string, unknown> }) =>
      Promise.resolve(admissoes.find((a) => casa(a, where)) ?? null),
  };
  const auditoria = {
    create: ({ data }: { data: { acao: string; alvo: string } }) => {
      auditorias.push({ acao: data.acao, alvo: data.alvo });
      return Promise.resolve({});
    },
  };
  // Usuarios e a fila de saida entram so para o aviso de vencidos (mensageria M3).
  const usuarios: {
    id: string;
    escritorioId: string;
    nome: string;
    email: string | null;
  }[] = [];
  const usuario = {
    findMany: ({ where }: { where: Record<string, unknown> }) => {
      const ids = (where.id as { in: string[] } | undefined)?.in ?? [];
      return Promise.resolve(
        usuarios.filter(
          (u) => u.escritorioId === where.escritorioId && ids.includes(u.id),
        ),
      );
    },
  };
  const outbox: Record<string, unknown>[] = [];
  const mensagemEmail = {
    findFirst: ({ where }: { where: Record<string, unknown> }) =>
      Promise.resolve(
        outbox.find(
          (m) =>
            m.escritorioId === where.escritorioId &&
            m.origem === where.origem &&
            m.referenciaId === where.referenciaId &&
            m.diaChave === where.diaChave,
        ) ?? null,
      ),
  };
  return {
    tx: { lembrete, admissao, auditoria, usuario, mensagemEmail } as never,
    lembretes,
    admissoes,
    usuarios,
    outbox,
    auditorias,
  };
}

let agora: Date;
let montado: ReturnType<typeof montarTx>;
let service: LembretesService;
let mensagens: {
  encaminhar: jest.Mock<
    Promise<{ id: string; estado: 'FILA' | 'ENVIADA' | 'FALHA' }>,
    [string, string | null, Record<string, unknown>]
  >;
};

beforeEach(() => {
  process.env.PRAXIS_RH_MASTER_KEY = CHAVE;
  agora = new Date('2026-12-04T15:00:00Z'); // 12:00 em Sao Paulo, dia 2026-12-04
  montado = montarTx();
  mensagens = {
    encaminhar: jest.fn((esc, usr, msg) => {
      montado.outbox.push({
        ...msg,
        escritorioId: esc,
        referenciaId: msg.referenciaId,
      });
      return Promise.resolve({ id: 'msg-1', estado: 'FILA' as const });
    }),
  };
  const tenant = {
    run: (_escritorioId: string, fn: (tx: never) => Promise<unknown>) =>
      fn(montado.tx),
  } as unknown as TenantPrismaService;
  service = new LembretesService(
    tenant,
    new AuditoriaService(),
    new CriptografiaService(),
    () => agora,
    mensagens as never,
    { temPendenciaAceita: jest.fn().mockResolvedValue(false) } as never,
  );
});

async function criarUm(titulo = 'cobrar RG da Ana', venceEm = '2026-12-04') {
  return service.criar(ESC, ADMIN.usuarioId, { titulo, venceEm });
}

describe('criar', () => {
  it('devolve o DTO com titulo, dia e situacao aberta; titulo some do banco cifrado', async () => {
    const dto = await service.criar(ESC, ANALISTA_DONO.usuarioId, {
      titulo: '  cobrar RG da Ana  ',
      venceEm: '2026-12-04',
    });
    expect(dto.titulo).toBe('cobrar RG da Ana');
    expect(dto.venceEm).toBe('2026-12-04');
    expect(dto.situacao).toBe('ABERTO');
    expect(dto.diasAteVencer).toBe(0);
    expect(dto.atrasado).toBe(false);
    expect(montado.lembretes[0].titulo).not.toContain('cobrar RG');
  });

  it('titulo cifrado com o AAD canonico Lembrete|titulo|<id>|<escritorioId>', async () => {
    const dto = await criarUm('cobrar RG da Ana');
    const cripto = new CriptografiaService();
    const guardado = montado.lembretes[0].titulo;
    expect(
      cripto.decifrar(ESC, guardado, `Lembrete|titulo|${dto.id}|${ESC}`),
    ).toBe('cobrar RG da Ana');
    expect(() =>
      cripto.decifrar(ESC, guardado, `Lembrete|titulo|${dto.id}|${OUTRO}`),
    ).toThrow();
  });

  it('grava auditoria CRIOU com alvo Lembrete:<id>, sem o titulo', async () => {
    const dto = await criarUm('segredo-do-titulo');
    expect(montado.auditorias).toEqual([
      { acao: 'CRIOU', alvo: `Lembrete:${dto.id}` },
    ]);
    expect(JSON.stringify(montado.auditorias)).not.toContain(
      'segredo-do-titulo',
    );
  });

  it('data inexistente (2026-02-30) e 400 sem ecoar o valor', async () => {
    await expect(
      service.criar(ESC, ADMIN.usuarioId, {
        titulo: 'x',
        venceEm: '2026-02-30',
      }),
    ).rejects.toThrow(BadRequestException);
    expect(montado.lembretes).toHaveLength(0);
  });

  it('admissao inexistente no escritorio = 404 generico', async () => {
    await expect(
      service.criar(ESC, ADMIN.usuarioId, {
        titulo: 'x',
        venceEm: '2026-12-04',
        admissaoId: randomUUID(),
      }),
    ).rejects.toThrow(new NotFoundException('nao encontrado'));
  });

  it('admissao do proprio escritorio e aceita', async () => {
    const admissaoId = randomUUID();
    montado.admissoes.push({ id: admissaoId, escritorioId: ESC });
    const dto = await service.criar(ESC, ADMIN.usuarioId, {
      titulo: 'x',
      venceEm: '2026-12-04',
      admissaoId,
    });
    expect(dto.admissaoId).toBe(admissaoId);
  });
});

describe('listar', () => {
  it('padrao ABERTOS: concluido fica de fora; ordem por vencimento', async () => {
    await criarUm('depois', '2026-12-20');
    const cedo = await criarUm('cedo', '2026-12-01');
    await service.concluir(ESC, ADMIN.usuarioId, cedo.id);
    await criarUm('hoje', '2026-12-04');
    const { itens } = await service.listar(ESC, {});
    expect(itens.map((i) => i.titulo)).toEqual(['hoje', 'depois']);
  });

  it('CONCLUIDOS traz so os concluidos', async () => {
    const a = await criarUm('a');
    await service.concluir(ESC, ADMIN.usuarioId, a.id);
    await criarUm('b');
    const { itens } = await service.listar(ESC, { situacao: 'CONCLUIDOS' });
    expect(itens.map((i) => i.titulo)).toEqual(['a']);
  });

  it('ate filtra pelo dia de vencimento (inclusive)', async () => {
    await criarUm('ate-dia', '2026-12-10');
    await criarUm('depois', '2026-12-20');
    const { itens } = await service.listar(ESC, { ate: '2026-12-10' });
    expect(itens.map((i) => i.titulo)).toEqual(['ate-dia']);
  });
});

describe('resumo', () => {
  it('conta atrasados, de hoje e proximos 7 dias so entre abertos', async () => {
    await criarUm('atrasado', '2026-12-01');
    await criarUm('hoje', '2026-12-04');
    await criarUm('amanha', '2026-12-05');
    await criarUm('dia-7', '2026-12-11');
    await criarUm('dia-8', '2026-12-12');
    const concluido = await criarUm('feito', '2026-12-02');
    await service.concluir(ESC, ADMIN.usuarioId, concluido.id);
    expect(await service.resumo(ESC)).toEqual({
      atrasados: 1,
      hoje: 1,
      proximos7Dias: 2,
    });
  });
});

describe('titulo fora de log', () => {
  it('criar, editar e falhar nao escrevem o titulo em console nem em stdout/stderr', async () => {
    const espioes = [
      jest.spyOn(console, 'log'),
      jest.spyOn(console, 'error'),
      jest.spyOn(console, 'warn'),
      jest.spyOn(process.stdout, 'write'),
      jest.spyOn(process.stderr, 'write'),
    ];
    espioes.forEach((e) => e.mockImplementation(() => true));
    try {
      const a = await criarUm('titulo-sigiloso-xyz');
      await service.atualizar(ESC, ADMIN.usuarioId, a.id, {
        titulo: 'outro-sigiloso-xyz',
      });
      await service
        .criar(ESC, ADMIN.usuarioId, {
          titulo: 'falha-sigilosa-xyz',
          venceEm: '2026-02-30',
        })
        .catch(() => undefined);
      const visto = JSON.stringify(espioes.map((e) => e.mock.calls));
      expect(visto).not.toContain('sigiloso-xyz');
      expect(visto).not.toContain('sigilosa-xyz');
    } finally {
      espioes.forEach((e) => e.mockRestore());
    }
  });
});

describe('resumo no fuso de Sao Paulo', () => {
  it('02:30 UTC do dia 04 e dia 03 em SP: lembrete do dia 03 conta como hoje, nao atrasado', async () => {
    agora = new Date('2026-12-04T02:30:00Z');
    await criarUm('hoje em SP', '2026-12-03');
    await criarUm('ontem em SP', '2026-12-02');
    expect(await service.resumo(ESC)).toEqual({
      atrasados: 1,
      hoje: 1,
      proximos7Dias: 0,
    });
  });
});

describe('atualizar', () => {
  it('sem titulo nem data = 400', async () => {
    const a = await criarUm();
    await expect(
      service.atualizar(ESC, ADMIN.usuarioId, a.id, {}),
    ).rejects.toThrow(BadRequestException);
  });

  it('muda o titulo (cifrado de novo) e a data; grava ALTEROU', async () => {
    const a = await criarUm('antigo');
    const dto = await service.atualizar(ESC, ADMIN.usuarioId, a.id, {
      titulo: 'novo',
      venceEm: '2026-12-09',
    });
    expect(dto.titulo).toBe('novo');
    expect(dto.venceEm).toBe('2026-12-09');
    expect(montado.auditorias.at(-1)).toEqual({
      acao: 'ALTEROU',
      alvo: `Lembrete:${a.id}`,
    });
  });

  it('id de outro escritorio = 404 generico', async () => {
    const a = await criarUm();
    await expect(
      service.atualizar(OUTRO, ADMIN.usuarioId, a.id, { titulo: 'x' }),
    ).rejects.toThrow(NotFoundException);
  });
});

describe('concluir e reabrir (idempotentes)', () => {
  it('concluir duas vezes mantem o concluidoEm da primeira e audita uma vez', async () => {
    const a = await criarUm();
    agora = new Date('2026-12-04T16:00:00Z');
    const primeira = await service.concluir(ESC, ANALISTA_DONO.usuarioId, a.id);
    agora = new Date('2026-12-04T18:00:00Z');
    const segunda = await service.concluir(ESC, ANALISTA_OUTRO.usuarioId, a.id);
    expect(segunda.concluidoEm).toBe(primeira.concluidoEm);
    expect(segunda.situacao).toBe('CONCLUIDO');
    expect(
      montado.auditorias.filter((x) => x.acao === 'CONCLUIU'),
    ).toHaveLength(1);
  });

  it('reabrir um aberto nao muda nada nem audita', async () => {
    const a = await criarUm();
    const dto = await service.reabrir(ESC, ADMIN.usuarioId, a.id);
    expect(dto.situacao).toBe('ABERTO');
    expect(montado.auditorias.some((x) => x.acao === 'REABRIU')).toBe(false);
  });

  it('reabrir devolve o lembrete a aberto', async () => {
    const a = await criarUm();
    await service.concluir(ESC, ADMIN.usuarioId, a.id);
    const dto = await service.reabrir(ESC, ADMIN.usuarioId, a.id);
    expect(dto.situacao).toBe('ABERTO');
    expect(dto.concluidoEm).toBeNull();
  });

  it('concluir de outro escritorio = 404', async () => {
    const a = await criarUm();
    await expect(
      service.concluir(OUTRO, ADMIN.usuarioId, a.id),
    ).rejects.toThrow(NotFoundException);
  });
});

describe('excluir', () => {
  it('analista que nao criou recebe 403 e o lembrete continua', async () => {
    const a = await service.criar(ESC, ANALISTA_DONO.usuarioId, {
      titulo: 'meu',
      venceEm: '2026-12-04',
    });
    await expect(service.excluir({ ...ANALISTA_OUTRO }, a.id)).rejects.toThrow(
      ForbiddenException,
    );
    expect(montado.lembretes).toHaveLength(1);
  });

  it('quem criou apaga e grava EXCLUIU', async () => {
    const a = await service.criar(ESC, ANALISTA_DONO.usuarioId, {
      titulo: 'meu',
      venceEm: '2026-12-04',
    });
    await service.excluir({ ...ANALISTA_DONO }, a.id);
    expect(montado.lembretes).toHaveLength(0);
    expect(montado.auditorias.at(-1)).toEqual({
      acao: 'EXCLUIU',
      alvo: `Lembrete:${a.id}`,
    });
  });

  it('ADMIN apaga o de outro usuario', async () => {
    const a = await service.criar(ESC, ANALISTA_DONO.usuarioId, {
      titulo: 'meu',
      venceEm: '2026-12-04',
    });
    await service.excluir({ ...ADMIN }, a.id);
    expect(montado.lembretes).toHaveLength(0);
  });

  it('id inexistente ou de outro escritorio = 404 (nao 403)', async () => {
    const a = await criarUm();
    await expect(
      service.excluir({ ...ADMIN, escritorioId: OUTRO }, a.id),
    ).rejects.toThrow(NotFoundException);
  });
});

describe('avisarVencidos (mensageria M3)', () => {
  function usuarioComEmail(id = randomUUID(), email = 'dono@escritorio.com') {
    montado.usuarios.push({ id, escritorioId: ESC, nome: 'Dono', email });
    return id;
  }

  it('agrega os vencidos de um usuario em um unico e-mail, com os titulos decifrados', async () => {
    const dono = usuarioComEmail();
    await service.criar(ESC, dono, {
      titulo: 'RG da Ana',
      venceEm: '2026-12-02',
    });
    await service.criar(ESC, dono, {
      titulo: 'Atestado do Bob',
      venceEm: '2026-12-04',
    });
    await service.criar(ESC, dono, {
      titulo: 'faro do futuro',
      venceEm: '2026-12-05',
    });

    const saida = await service.avisarVencidos(ESC, ADMIN.usuarioId);
    expect(saida).toEqual({ avisados: 1, jaAvisados: 0, semEmail: 0 });
    expect(mensagens.encaminhar).toHaveBeenCalledTimes(1);
    const [esc, ator, msg] = mensagens.encaminhar.mock.calls[0];
    expect(esc).toBe(ESC);
    expect(ator).toBe(ADMIN.usuarioId);
    expect(msg).toMatchObject({
      origem: 'LEMBRETE',
      destinatario: 'dono@escritorio.com',
      assunto: 'Lembretes vencendo (2)',
      referenciaId: dono,
      diaChave: '2026-12-04',
      aguardar: false,
    });
    const corpo = String(msg.corpo);
    expect(corpo).toContain('RG da Ana (vence 02/12/2026)');
    expect(corpo).toContain('Atestado do Bob (vence 04/12/2026)');
    expect(corpo).not.toContain('faro do futuro');
  });

  it('concluido nao entra no aviso', async () => {
    const dono = usuarioComEmail();
    const a = await service.criar(ESC, dono, {
      titulo: 'velho',
      venceEm: '2026-12-01',
    });
    const linha = montado.lembretes.find((l) => l.id === a.id);
    if (linha) linha.concluidoEm = new Date('2026-12-02T10:00:00Z');
    const saida = await service.avisarVencidos(ESC, ADMIN.usuarioId);
    expect(saida).toEqual({ avisados: 0, jaAvisados: 0, semEmail: 0 });
    expect(mensagens.encaminhar).not.toHaveBeenCalled();
  });

  it('criador sem e-mail conta semEmail e nao trava os demais', async () => {
    const semEmail = usuarioComEmail(undefined, null);
    const comEmail = usuarioComEmail();
    await service.criar(ESC, semEmail, {
      titulo: 'sem caixa',
      venceEm: '2026-12-03',
    });
    await service.criar(ESC, comEmail, {
      titulo: 'com caixa',
      venceEm: '2026-12-03',
    });
    const saida = await service.avisarVencidos(ESC, ADMIN.usuarioId);
    expect(saida).toEqual({ avisados: 1, jaAvisados: 0, semEmail: 1 });
  });

  it('mesmo dia nao reavisa: a fila ja tem a linha de hoje', async () => {
    const dono = usuarioComEmail();
    await service.criar(ESC, dono, { titulo: 'coisa', venceEm: '2026-12-03' });
    await service.avisarVencidos(ESC, ADMIN.usuarioId);
    const saida = await service.avisarVencidos(ESC, ADMIN.usuarioId);
    expect(saida).toEqual({ avisados: 0, jaAvisados: 1, semEmail: 0 });
    expect(mensagens.encaminhar).toHaveBeenCalledTimes(1);
  });

  it('nada vencido: zeros e nenhum e-mail', async () => {
    usuarioComEmail();
    await service.criar(ESC, ADMIN.usuarioId, {
      titulo: 'amanha',
      venceEm: '2026-12-05',
    });
    const saida = await service.avisarVencidos(ESC, ADMIN.usuarioId);
    expect(saida).toEqual({ avisados: 0, jaAvisados: 0, semEmail: 0 });
    expect(mensagens.encaminhar).not.toHaveBeenCalled();
  });
});
