import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { AuditoriaService } from '../auditoria/auditoria.service';
import { AusenciasService } from './ausencias.service';

const ESC = randomUUID();
const USU = randomUUID();
const VIN = randomUUID();
const AGORA = new Date('2026-06-01T15:00:00Z');

const dia = (s: string) => new Date(`${s}T00:00:00Z`);

type Linha = {
  id: string;
  vinculoId: string;
  tipo: string;
  inicio: Date;
  fim: Date;
  situacao: string;
  observacao: string | null;
  criadoEm: Date;
  origem?: string;
};

// tx falso: o vinculo (com lock) e as ausencias do vinculo; grava e audita em memoria.
function montar(
  opcoes: { vinculoExiste?: boolean; linha?: Partial<Linha> } = {},
) {
  const linhaBase: Linha = {
    id: randomUUID(),
    vinculoId: VIN,
    tipo: 'ATESTADO',
    inicio: dia('2026-04-01'),
    fim: dia('2026-04-02'),
    situacao: 'REGISTRADA',
    observacao: null,
    criadoEm: AGORA,
    ...opcoes.linha,
  };
  const queryRaw = jest.fn(() =>
    Promise.resolve(
      opcoes.vinculoExiste === false
        ? []
        : [{ dataAdmissao: dia('2025-03-10'), dataDesligamento: null }],
    ),
  );
  const findFirst = jest.fn(() => Promise.resolve(linhaBase));
  const findMany = jest.fn(() => Promise.resolve([]));
  const create = jest.fn(({ data }: { data: Record<string, unknown> }) =>
    Promise.resolve({ ...data, criadoEm: AGORA }),
  );
  const updateMany = jest.fn(() => Promise.resolve({ count: 1 }));
  const auditCreate = jest.fn(() => Promise.resolve({}));
  const tx = {
    $queryRaw: queryRaw,
    ausencia: { findFirst, findMany, create, updateMany },
    auditoria: { create: auditCreate },
  };
  const tenant = {
    run: jest.fn((_e: string, fn: (t: unknown) => unknown) => fn(tx)),
  };
  const cripto = {
    cifrar: jest.fn(() => 'v1.k1.iv.tag.ct'),
    decifrar: jest.fn(() => 'texto claro'),
  };
  const service = new AusenciasService(
    tenant as never,
    new AuditoriaService(),
    cripto as never,
    () => AGORA,
    // DP desligado no mock: o bloqueio da task 11 e inercia nesta suite.
    { estaAtivo: () => Promise.resolve(false) } as never,
  );
  return {
    service,
    tenant,
    tx,
    queryRaw,
    findFirst,
    findMany,
    create,
    updateMany,
    auditCreate,
    cripto,
    linhaBase,
  };
}

const CRIAR = {
  vinculoId: VIN,
  tipo: 'ATESTADO' as const,
  inicio: '2026-04-01',
  fim: '2026-04-02',
};

describe('AusenciasService.criar', () => {
  it('fim antes do inicio: 400 antes de abrir transacao', async () => {
    const { service, tenant } = montar();
    await expect(
      service.criar(ESC, USU, { ...CRIAR, fim: '2026-03-31' }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(tenant.run).not.toHaveBeenCalled();
  });

  it('vinculo que nao existe no escritorio: 404 generico', async () => {
    const { service } = montar({ vinculoExiste: false });
    await expect(service.criar(ESC, USU, CRIAR)).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('observacao e cifrada com o AAD da ausencia (id e escritorio) e nunca vai em claro', async () => {
    const { service, create, cripto } = montar();
    const dto = await service.criar(ESC, USU, {
      ...CRIAR,
      observacao: '  dor lombar  ',
    });
    const id = (create.mock.calls[0][0] as { data: { id: string } }).data.id;
    expect(cripto.cifrar).toHaveBeenCalledWith(
      ESC,
      'dor lombar',
      `Ausencia|observacao|${id}|${ESC}`,
    );
    expect(create.mock.calls[0][0].data).toMatchObject({
      observacao: 'v1.k1.iv.tag.ct',
      situacao: 'REGISTRADA',
    });
    expect(dto.observacao).toBe('texto claro');
    expect(dto.dias).toBe(2);
  });

  it('sem observacao: nada cifrado, coluna null', async () => {
    const { service, create, cripto } = montar();
    await service.criar(ESC, USU, CRIAR);
    expect(cripto.cifrar).not.toHaveBeenCalled();
    expect(create.mock.calls[0][0].data.observacao).toBeNull();
  });

  it('ferias nascem PREVISTA e a auditoria registra CRIOU sem a observacao', async () => {
    const { service, create, auditCreate } = montar();
    await service.criar(ESC, USU, {
      vinculoId: VIN,
      tipo: 'FERIAS',
      inicio: '2026-06-01',
      fim: '2026-06-14',
      observacao: 'segredo',
    });
    expect(create.mock.calls[0][0].data.situacao).toBe('PREVISTA');
    const trilha = JSON.stringify(auditCreate.mock.calls);
    expect(trilha).toContain('CRIOU');
    expect(trilha).not.toContain('segredo');
  });
});

describe('AusenciasService.atualizar', () => {
  it('corpo sem campo: 400 sem tocar no banco', async () => {
    const { service, tenant } = montar();
    await expect(
      service.atualizar(ESC, USU, randomUUID(), {}),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(tenant.run).not.toHaveBeenCalled();
  });

  it('ausencia cancelada nao muda: 409', async () => {
    const { service, updateMany } = montar({
      linha: { situacao: 'CANCELADA', tipo: 'ATESTADO' },
    });
    await expect(
      service.atualizar(ESC, USU, randomUUID(), { observacao: 'x' }),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(updateMany).not.toHaveBeenCalled();
  });
});

describe('AusenciasService: ausencia de ferias coletivas so muda pela campanha', () => {
  const TEXTO = 'Ausência de férias coletivas: altere pela campanha.';
  const coletiva = { origem: 'COLETIVA', tipo: 'FERIAS', situacao: 'PREVISTA' };

  it('atualizar, registrar e cancelar: 409 com texto fixo e sem gravar', async () => {
    const { service, tx } = montar({ linha: coletiva });
    const id = randomUUID();
    await expect(
      service.atualizar(ESC, USU, id, { observacao: 'x' }),
    ).rejects.toThrow(new ConflictException(TEXTO));
    await expect(service.registrar(ESC, USU, id)).rejects.toThrow(
      new ConflictException(TEXTO),
    );
    await expect(service.cancelar(ESC, USU, id)).rejects.toThrow(
      new ConflictException(TEXTO),
    );
    expect(tx.ausencia.updateMany).not.toHaveBeenCalled();
  });

  it('coletiva ja cancelada tambem responde 409 (nao e idempotente por aqui)', async () => {
    const { service } = montar({
      linha: { ...coletiva, situacao: 'CANCELADA' },
    });
    await expect(service.cancelar(ESC, USU, randomUUID())).rejects.toThrow(
      new ConflictException(TEXTO),
    );
  });
});

describe('AusenciasService.registrar e cancelar', () => {
  it('registrar cancelada: 409', async () => {
    const { service } = montar({ linha: { situacao: 'CANCELADA' } });
    await expect(
      service.registrar(ESC, USU, randomUUID()),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('registrar ja registrada: idempotente, sem update nem auditoria', async () => {
    const { service, updateMany, auditCreate } = montar();
    await service.registrar(ESC, USU, randomUUID());
    expect(updateMany).not.toHaveBeenCalled();
    expect(auditCreate).not.toHaveBeenCalled();
  });

  it('cancelar ja cancelada: idempotente, sem update nem auditoria', async () => {
    const { service, updateMany, auditCreate } = montar({
      linha: { situacao: 'CANCELADA' },
    });
    await service.cancelar(ESC, USU, randomUUID());
    expect(updateMany).not.toHaveBeenCalled();
    expect(auditCreate).not.toHaveBeenCalled();
  });

  it('cancelar ativa: marca CANCELADA com canceladoEm e audita CANCELOU', async () => {
    const { service, updateMany, auditCreate } = montar();
    await service.cancelar(ESC, USU, randomUUID());
    expect(updateMany.mock.calls[0][0]).toMatchObject({
      data: { situacao: 'CANCELADA', canceladoEm: AGORA },
    });
    expect(JSON.stringify(auditCreate.mock.calls)).toContain('CANCELOU');
  });
});

describe('AusenciasService: escritorio em toda consulta e segredo fora de log, erro e auditoria', () => {
  it('lock do vinculo, leitura da ausencia, agenda e listagem filtram pelo escritorio', async () => {
    const { service, queryRaw, findFirst, findMany } = montar();
    const id = randomUUID();
    await service.atualizar(ESC, USU, id, {
      inicio: '2026-04-01',
      fim: '2026-04-03',
    });
    const valores = (queryRaw.mock.calls[0] as unknown as unknown[]).slice(1);
    expect(valores).toEqual(expect.arrayContaining([VIN, ESC]));
    expect(findFirst.mock.calls[0][0]).toMatchObject({
      where: { id, escritorioId: ESC },
    });
    expect(findMany.mock.calls[0][0]).toMatchObject({
      where: { escritorioId: ESC, vinculoId: VIN },
    });
    await service.listar(ESC, USU, {});
    expect(findMany.mock.calls[1][0]).toMatchObject({
      where: { escritorioId: ESC },
    });
  });

  it('observacao fora de console, de erro e da auditoria (criar e alterar)', async () => {
    const espioes = (['log', 'info', 'warn', 'error', 'debug'] as const).map(
      (m) => jest.spyOn(console, m).mockImplementation(() => undefined),
    );
    try {
      const a = montar();
      await a.service.criar(ESC, USU, {
        ...CRIAR,
        observacao: 'segredo-saude',
      });
      await a.service.atualizar(ESC, USU, randomUUID(), {
        observacao: 'segredo-saude',
      });
      expect(JSON.stringify(a.auditCreate.mock.calls)).not.toContain('segredo');
      for (const e of espioes) {
        expect(JSON.stringify(e.mock.calls)).not.toContain('segredo');
      }
      const longa = 'segredo-saude' + 'a'.repeat(500);
      const erro = await a.service
        .criar(ESC, USU, { ...CRIAR, observacao: longa })
        .catch((e: Error) => e);
      expect(erro).toBeInstanceOf(BadRequestException);
      expect((erro as Error).message).not.toContain('segredo');
    } finally {
      espioes.forEach((e) => e.mockRestore());
    }
  });
});

describe('AusenciasService: calendario filtra pelo escritorio e so por pedida, prevista e registrada', () => {
  it('janela (de/ate) e mes', async () => {
    const { service, findMany } = montar();
    await service.janela(ESC, USU, '2026-04-01', '2026-04-30');
    await service.calendario(ESC, USU, { mes: '2026-04' });
    for (const i of [0, 1]) {
      expect(findMany.mock.calls[i][0]).toMatchObject({
        where: {
          escritorioId: ESC,
          situacao: { in: ['PEDIDA', 'PREVISTA', 'REGISTRADA'] },
        },
      });
    }
  });
});
