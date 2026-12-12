import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { AuditoriaService } from '../auditoria/auditoria.service';
import { PedidosAusenciaService } from './pedidos-ausencia.service';

const ESC = randomUUID();
const USU = randomUUID();
const VIN = randomUUID();
const AGORA = new Date('2026-06-01T15:00:00Z');
const dia = (s: string) => new Date(`${s}T00:00:00Z`);
const OBS_SECRETA = 'texto clinico sigiloso do pedido';

type Linha = {
  id: string;
  vinculoId: string;
  tipo: string;
  inicio: Date;
  fim: Date;
  situacao: string;
  origem: string;
  observacao: string | null;
  motivoRecusa: string | null;
  criadoEm: Date;
  decididoEm: Date | null;
};

// tx em memoria: o updateMany grava na linha, o findFirst devolve o estado atual. Ocupando = PREVISTA/REGISTRADA do vinculo.
function montar(
  inicial: Partial<Linha>,
  ocupando: { id: string; tipo: string; inicio: Date; fim: Date }[] = [],
) {
  const estado: Linha = {
    id: randomUUID(),
    vinculoId: VIN,
    tipo: 'ATESTADO',
    inicio: dia('2026-08-03'),
    fim: dia('2026-08-04'),
    situacao: 'PEDIDA',
    origem: 'PEDIDO',
    observacao: null,
    motivoRecusa: null,
    criadoEm: AGORA,
    decididoEm: null,
    ...inicial,
  };
  const tx = {
    $queryRaw: jest.fn(() =>
      Promise.resolve([
        { dataAdmissao: dia('2025-03-10'), dataDesligamento: null },
      ]),
    ),
    ausencia: {
      findFirst: jest.fn(() => Promise.resolve({ ...estado })),
      findMany: jest.fn(({ where }: { where: { situacao?: unknown } }) =>
        Promise.resolve(
          typeof where.situacao === 'object' ? ocupando : [{ ...estado }],
        ),
      ),
      create: jest.fn(({ data }: { data: Record<string, unknown> }) => {
        Object.assign(estado, data, { criadoEm: AGORA, decididoEm: null });
        return Promise.resolve({ ...estado });
      }),
      updateMany: jest.fn(({ data }: { data: Partial<Linha> }) => {
        Object.assign(estado, data);
        return Promise.resolve({ count: 1 });
      }),
    },
    auditoria: { create: jest.fn(() => Promise.resolve({})) },
  };
  const tenant = {
    run: jest.fn((_e: string, fn: (t: unknown) => unknown) => fn(tx)),
  };
  const cripto = {
    cifrar: jest.fn(() => 'v1.cifrado'),
    decifrar: jest.fn(() => 'texto claro'),
  };
  const auditoria = new AuditoriaService();
  const service = new PedidosAusenciaService(
    tenant as never,
    auditoria,
    cripto as never,
    () => AGORA,
    // DP desligado no mock: o bloqueio da task 11 e inercia nesta suite.
    { estaAtivo: () => Promise.resolve(false) } as never,
  );
  return { service, tx, estado, cripto };
}

describe('PedidosAusenciaService: pedir', () => {
  it('nasce PEDIDA com origem PEDIDO; sobreposicao com ausencia aprovada NAO bloqueia o pedido', async () => {
    const { service, tx } = montar({}, [
      {
        id: 'x',
        tipo: 'ATESTADO',
        inicio: dia('2026-08-03'),
        fim: dia('2026-08-04'),
      },
    ]);
    const dto = await service.pedir(ESC, USU, {
      vinculoId: VIN,
      tipo: 'ATESTADO',
      inicio: '2026-08-03',
      fim: '2026-08-04',
    });
    expect(dto.situacao).toBe('PEDIDA');
    expect(dto.origem).toBe('PEDIDO');
    expect(tx.ausencia.create).toHaveBeenCalledTimes(1);
  });

  it('observacao vai cifrada e nunca entra na auditoria', async () => {
    const { service, tx, cripto } = montar({});
    await service.pedir(ESC, USU, {
      vinculoId: VIN,
      tipo: 'ATESTADO',
      inicio: '2026-08-03',
      fim: '2026-08-04',
      observacao: OBS_SECRETA,
    });
    expect(cripto.cifrar).toHaveBeenCalledWith(
      ESC,
      OBS_SECRETA,
      expect.stringContaining('observacao'),
    );
    expect(JSON.stringify(tx.auditoria.create.mock.calls)).not.toContain(
      OBS_SECRETA,
    );
  });

  it('regra objetiva de ferias ja vale no pedido: 30 dias', async () => {
    const { service } = montar({});
    await expect(
      service.pedir(ESC, USU, {
        vinculoId: VIN,
        tipo: 'FERIAS',
        inicio: '2026-08-03',
        fim: '2026-09-05',
      }),
    ).rejects.toThrow(BadRequestException);
  });
});

describe('PedidosAusenciaService: aprovar', () => {
  it('ATESTADO pedido vira REGISTRADA e grava quem decidiu e quando; audita APROVOU', async () => {
    const { service, estado, tx } = montar({});
    const dto = await service.aprovar(ESC, USU, estado.id);
    expect(dto.situacao).toBe('REGISTRADA');
    expect(dto.decididoEm).toBe(AGORA.toISOString());
    expect(tx.ausencia.updateMany).toHaveBeenCalledWith({
      where: { id: estado.id, escritorioId: ESC, situacao: 'PEDIDA' },
      data: {
        situacao: 'REGISTRADA',
        decididoPorId: USU,
        decididoEm: AGORA,
      },
    });
    expect(tx.auditoria.create).toHaveBeenCalledWith({
      data: {
        escritorioId: ESC,
        usuarioId: USU,
        acao: 'APROVOU',
        alvo: `Ausencia:${estado.id}`,
      },
    });
  });

  it('FERIAS pedida vira PREVISTA', async () => {
    const { service, estado } = montar({
      tipo: 'FERIAS',
      inicio: dia('2026-08-03'),
      fim: dia('2026-08-17'),
    });
    const dto = await service.aprovar(ESC, USU, estado.id);
    expect(dto.situacao).toBe('PREVISTA');
  });

  it('regra de ferias e revalidada na aprovacao: FERIAS pedida acima de 30 dias = 400 e nada gravado', async () => {
    const { service, estado, tx } = montar({
      tipo: 'FERIAS',
      inicio: dia('2026-08-03'),
      fim: dia('2026-09-05'),
    });
    await expect(service.aprovar(ESC, USU, estado.id)).rejects.toThrow(
      BadRequestException,
    );
    expect(tx.ausencia.updateMany).not.toHaveBeenCalled();
  });

  it('periodo que cruza ausencia aprovada: 409 e nada gravado', async () => {
    const { service, estado, tx } = montar({}, [
      {
        id: 'outra',
        tipo: 'FALTA',
        inicio: dia('2026-08-04'),
        fim: dia('2026-08-05'),
      },
    ]);
    await expect(service.aprovar(ESC, USU, estado.id)).rejects.toThrow(
      ConflictException,
    );
    expect(tx.ausencia.updateMany).not.toHaveBeenCalled();
  });

  it('ja aprovado: 200 com o mesmo resultado, sem nova gravacao', async () => {
    const { service, estado, tx } = montar({
      situacao: 'REGISTRADA',
      decididoEm: AGORA,
    });
    const dto = await service.aprovar(ESC, USU, estado.id);
    expect(dto.situacao).toBe('REGISTRADA');
    expect(tx.ausencia.updateMany).not.toHaveBeenCalled();
  });

  it('pedido recusado: 409 (decisao oposta); cancelado: 409', async () => {
    const recusado = montar({ situacao: 'RECUSADA' });
    await expect(
      recusado.service.aprovar(ESC, USU, recusado.estado.id),
    ).rejects.toThrow(ConflictException);
    const cancelado = montar({ situacao: 'CANCELADA' });
    await expect(
      cancelado.service.aprovar(ESC, USU, cancelado.estado.id),
    ).rejects.toThrow(ConflictException);
  });

  it('ausencia lancada direto (origem DIRETA) nao e pedido: 409', async () => {
    const { service, estado } = montar({
      origem: 'DIRETA',
      situacao: 'REGISTRADA',
    });
    await expect(service.aprovar(ESC, USU, estado.id)).rejects.toThrow(
      'ausencia nao e pedido',
    );
  });

  it('id inexistente ou de outro escritorio: 404 generico', async () => {
    const tx = {
      $queryRaw: jest.fn(() =>
        Promise.resolve([
          { dataAdmissao: dia('2025-03-10'), dataDesligamento: null },
        ]),
      ),
      ausencia: { findFirst: jest.fn(() => Promise.resolve(null)) },
    };
    const service = new PedidosAusenciaService(
      { run: (_e: string, fn: (t: unknown) => unknown) => fn(tx) } as never,
      new AuditoriaService(),
      { cifrar: jest.fn(), decifrar: jest.fn() } as never,
      () => AGORA,
      { estaAtivo: () => Promise.resolve(false) } as never,
    );
    await expect(service.aprovar(ESC, USU, randomUUID())).rejects.toThrow(
      NotFoundException,
    );
  });
});

describe('PedidosAusenciaService: recusar', () => {
  it('recusa com motivo: motivo cifrado com AAD proprio, decisao gravada, auditoria sem o texto', async () => {
    const { service, estado, tx, cripto } = montar({});
    const dto = await service.recusar(
      ESC,
      USU,
      estado.id,
      'falta de cobertura',
    );
    expect(dto.situacao).toBe('RECUSADA');
    expect(dto.motivoRecusa).toBe('texto claro');
    expect(cripto.cifrar).toHaveBeenCalledWith(
      ESC,
      'falta de cobertura',
      expect.stringContaining('motivoRecusa'),
    );
    expect(JSON.stringify(tx.auditoria.create.mock.calls)).not.toContain(
      'falta de cobertura',
    );
  });

  it('sem motivo: null, sem cifrar', async () => {
    const { service, estado, cripto } = montar({});
    const dto = await service.recusar(ESC, USU, estado.id, undefined);
    expect(dto.motivoRecusa).toBeNull();
    expect(cripto.cifrar).not.toHaveBeenCalled();
  });

  it('motivo de 201 caracteres: 400 antes de tocar no banco', async () => {
    const { service, estado, tx } = montar({});
    await expect(
      service.recusar(ESC, USU, estado.id, 'x'.repeat(201)),
    ).rejects.toThrow(BadRequestException);
    expect(tx.ausencia.updateMany).not.toHaveBeenCalled();
  });

  it('ja recusado: 200, sem nova gravacao; aceito: 409', async () => {
    const ja = montar({ situacao: 'RECUSADA' });
    await ja.service.recusar(ESC, USU, ja.estado.id, null);
    expect(ja.tx.ausencia.updateMany).not.toHaveBeenCalled();
    const aceito = montar({
      situacao: 'PREVISTA',
      tipo: 'FERIAS',
      inicio: dia('2026-08-03'),
      fim: dia('2026-08-17'),
    });
    await expect(
      aceito.service.recusar(ESC, USU, aceito.estado.id, null),
    ).rejects.toThrow(ConflictException);
  });
});

describe('PedidosAusenciaService: desfazer decisao', () => {
  it('recusada com inicio no futuro volta a PEDIDA, limpando decisao e motivo', async () => {
    const { service, estado } = montar({
      situacao: 'RECUSADA',
      decididoEm: AGORA,
      motivoRecusa: 'v1.cifrado',
    });
    const dto = await service.desfazerDecisao(ESC, USU, estado.id);
    expect(dto.situacao).toBe('PEDIDA');
    expect(dto.decididoEm).toBeNull();
    expect(dto.motivoRecusa).toBeNull();
  });

  it('aprovada com inicio ja passado: 409 e nada gravado', async () => {
    const { service, estado, tx } = montar({
      situacao: 'REGISTRADA',
      decididoEm: AGORA,
      inicio: dia('2026-05-30'),
      fim: dia('2026-05-31'),
    });
    await expect(service.desfazerDecisao(ESC, USU, estado.id)).rejects.toThrow(
      'decisao so pode ser desfeita antes do inicio do periodo',
    );
    expect(tx.ausencia.updateMany).not.toHaveBeenCalled();
  });

  it('aprovada que comeca hoje (dia civil de Sao Paulo): 409; amanha: volta a PEDIDA', async () => {
    const hoje = montar({
      situacao: 'REGISTRADA',
      decididoEm: AGORA,
      inicio: dia('2026-06-01'),
      fim: dia('2026-06-02'),
    });
    await expect(
      hoje.service.desfazerDecisao(ESC, USU, hoje.estado.id),
    ).rejects.toThrow(ConflictException);
    const amanha = montar({
      situacao: 'REGISTRADA',
      decididoEm: AGORA,
      inicio: dia('2026-06-02'),
      fim: dia('2026-06-03'),
    });
    const dto = await amanha.service.desfazerDecisao(
      ESC,
      USU,
      amanha.estado.id,
    );
    expect(dto.situacao).toBe('PEDIDA');
  });

  it('ja pendente: 200 como esta; cancelada: 409', async () => {
    const pendente = montar({});
    const dto = await pendente.service.desfazerDecisao(
      ESC,
      USU,
      pendente.estado.id,
    );
    expect(dto.situacao).toBe('PEDIDA');
    expect(pendente.tx.ausencia.updateMany).not.toHaveBeenCalled();
    const cancelada = montar({ situacao: 'CANCELADA' });
    await expect(
      cancelada.service.desfazerDecisao(ESC, USU, cancelada.estado.id),
    ).rejects.toThrow(ConflictException);
  });
});

describe('PedidosAusenciaService: listar', () => {
  it('lista de pedidos com observacao deixa rastro LEU; sem observacao nao audita', async () => {
    const { service, tx, estado } = montar({ observacao: 'v1.cifrado' });
    const r = await service.listar(ESC, USU, { situacao: 'PEDIDA' });
    expect(r.itens).toHaveLength(1);
    expect(r.itens[0].observacao).toBe('texto claro');
    expect(tx.auditoria.create).toHaveBeenCalledWith({
      data: {
        escritorioId: ESC,
        usuarioId: USU,
        acao: 'LEU',
        alvo: 'Ausencia',
      },
    });
    expect(estado.origem).toBe('PEDIDO');
  });
});

describe('PedidosAusenciaService: listar com limite', () => {
  it('limite corta no banco (take), antes de decifrar; sem limite, teto de 200; limite acima do teto, 200', async () => {
    const { service, tx } = montar({});
    await service.listar(ESC, USU, {}, 10);
    await service.listar(ESC, USU, {});
    await service.listar(ESC, USU, {}, 5000);
    const takes = tx.ausencia.findMany.mock.calls.map(
      (c) => (c[0] as unknown as { take: number }).take,
    );
    expect(takes).toEqual([10, 200, 200]);
  });
});

describe('PedidosAusenciaService: escritorio em toda consulta e segredo fora de log, erro e auditoria', () => {
  it('observacao do pedido fora de console, de erro e da auditoria (pedir)', async () => {
    const espioes = (['log', 'info', 'warn', 'error', 'debug'] as const).map(
      (m) => jest.spyOn(console, m).mockImplementation(() => undefined),
    );
    try {
      const { service, tx } = montar({});
      const base = {
        vinculoId: VIN,
        tipo: 'ATESTADO' as const,
        inicio: '2026-08-03',
        fim: '2026-08-04',
      };
      await service.pedir(ESC, USU, { ...base, observacao: 'obs-segredo' });
      expect(JSON.stringify(tx.auditoria.create.mock.calls)).not.toContain(
        'segredo',
      );
      for (const e of espioes) {
        expect(JSON.stringify(e.mock.calls)).not.toContain('segredo');
      }
      const erro = await service
        .pedir(ESC, USU, {
          ...base,
          observacao: 'obs-segredo' + 'a'.repeat(500),
        })
        .catch((e: Error) => e);
      expect(erro).toBeInstanceOf(BadRequestException);
      expect((erro as Error).message).not.toContain('segredo');
    } finally {
      espioes.forEach((e) => e.mockRestore());
    }
  });

  it('listar filtra pelo escritorio e so por pedidos', async () => {
    const { service, tx } = montar({});
    await service.listar(ESC, USU, {});
    expect(tx.ausencia.findMany.mock.calls[0][0]).toMatchObject({
      where: { escritorioId: ESC, origem: 'PEDIDO', situacao: 'PEDIDA' },
    });
  });

  it('motivo da recusa usa o AAD canonico Ausencia|motivoRecusa|id|escritorioId ao cifrar e ao decifrar', async () => {
    const { service, estado, cripto } = montar({});
    await service.recusar(ESC, USU, estado.id, 'sem cobertura');
    const aad = `Ausencia|motivoRecusa|${estado.id}|${ESC}`;
    expect(cripto.cifrar).toHaveBeenCalledWith(ESC, 'sem cobertura', aad);
    expect(cripto.decifrar).toHaveBeenCalledWith(ESC, 'v1.cifrado', aad);
  });

  it('motivo fora de console, de erro e da auditoria (recusar e 400 de motivo longo)', async () => {
    const espioes = (['log', 'info', 'warn', 'error', 'debug'] as const).map(
      (m) => jest.spyOn(console, m).mockImplementation(() => undefined),
    );
    try {
      const { service, estado, tx } = montar({});
      await service.recusar(ESC, USU, estado.id, 'motivo-segredo-saude');
      expect(JSON.stringify(tx.auditoria.create.mock.calls)).not.toContain(
        'segredo',
      );
      for (const e of espioes) {
        expect(JSON.stringify(e.mock.calls)).not.toContain('segredo');
      }
      const longo = 'motivo-segredo-saude' + 'a'.repeat(200);
      const erro = await service
        .recusar(ESC, USU, estado.id, longo)
        .catch((e: Error) => e);
      expect(erro).toBeInstanceOf(BadRequestException);
      expect((erro as Error).message).not.toContain('segredo');
    } finally {
      espioes.forEach((e) => e.mockRestore());
    }
  });
});
