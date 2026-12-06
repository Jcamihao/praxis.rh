import { randomUUID } from 'node:crypto';
import { TenantPrismaService } from '../prisma/tenant-prisma.service';
import { AdmissoesService } from './admissoes.service';

// Unitario do GET /admissoes/indicadores: as tres contagens e os filtros que cada uma carrega.
// O tx falso devolve contagens em fila e guarda os `where` para assercao.

const escritorioId = randomUUID();
// 12:00 UTC = 09:00 de Sao Paulo em 2026-12-01: hoje paulistano = 2026-12-01.
const AGORA = new Date('2026-12-01T12:00:00.000Z');
const ABERTAS = ['AGUARDANDO_CANDIDATO', 'EM_CONFERENCIA'];

function montar(contagens: {
  abertas: number;
  comecam: number;
  enviado: number;
}) {
  const countAdmissao = jest
    .fn<Promise<number>, [unknown]>()
    .mockResolvedValueOnce(contagens.abertas)
    .mockResolvedValueOnce(contagens.comecam);
  const countDocumento = jest.fn<Promise<number>, [unknown]>(() =>
    Promise.resolve(contagens.enviado),
  );
  const tx = {
    admissao: { count: countAdmissao },
    documentoEnviado: { count: countDocumento },
  };
  const run = jest.fn((_esc: string, fn: (t: typeof tx) => Promise<unknown>) =>
    fn(tx),
  );
  const tenant = { run } as unknown as TenantPrismaService;
  const service = new AdmissoesService(
    tenant,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
  );
  return { service, run, countAdmissao, countDocumento };
}

beforeEach(() => {
  jest.useFakeTimers().setSystemTime(AGORA);
});

afterEach(() => {
  jest.useRealTimers();
});

describe('AdmissoesService.indicadores', () => {
  it('devolve as tres contagens na forma do contrato', async () => {
    const { service } = montar({ abertas: 4, comecam: 2, enviado: 1 });
    await expect(service.indicadores(escritorioId)).resolves.toEqual({
      abertas: 4,
      comecamEm7Dias: 2,
      paraConferir: 1,
    });
  });

  it(' roda uma unica vez, no escritorio do token', async () => {
    const { service, run } = montar({ abertas: 0, comecam: 0, enviado: 0 });
    await service.indicadores(escritorioId);
    expect(run).toHaveBeenCalledTimes(1);
    expect(run).toHaveBeenCalledWith(escritorioId, expect.any(Function));
  });

  it('as duas contagens de admissao carregam escritorio e estados abertos', async () => {
    const { service, countAdmissao } = montar({
      abertas: 1,
      comecam: 1,
      enviado: 0,
    });
    await service.indicadores(escritorioId);
    expect(countAdmissao).toHaveBeenCalledTimes(2);
    expect(countAdmissao.mock.calls[0][0]).toEqual({
      where: { escritorioId, status: { in: ABERTAS } },
    });
    const segunda = countAdmissao.mock.calls[1][0] as {
      where: Record<string, unknown>;
    };
    expect(segunda.where.escritorioId).toBe(escritorioId);
    expect(segunda.where.status).toEqual({ in: ABERTAS });
  });

  it('a janela de inicio e [hoje, hoje+7] em meias-noites UTC, do dia paulistano', async () => {
    const { service, countAdmissao } = montar({
      abertas: 1,
      comecam: 1,
      enviado: 0,
    });
    await service.indicadores(escritorioId, AGORA);
    const segunda = countAdmissao.mock.calls[1][0] as {
      where: { dataInicio: { gte: Date; lte: Date } };
    };
    expect(segunda.where.dataInicio.gte.toISOString()).toBe(
      '2026-12-01T00:00:00.000Z',
    );
    expect(segunda.where.dataInicio.lte.toISOString()).toBe(
      '2026-12-08T00:00:00.000Z',
    );
  });

  it('em 23h de Sao Paulo a janela comeca no dia paulistano, nao no de UTC', async () => {
    const { service, countAdmissao } = montar({
      abertas: 1,
      comecam: 1,
      enviado: 0,
    });
    // 02:00 UTC de 02/12 = 23:00 de 01/12 em Sao Paulo.
    await service.indicadores(escritorioId, new Date('2026-12-02T02:00:00Z'));
    const segunda = countAdmissao.mock.calls[1][0] as {
      where: { dataInicio: { gte: Date } };
    };
    expect(segunda.where.dataInicio.gte.toISOString()).toBe(
      '2026-12-01T00:00:00.000Z',
    );
  });

  it('o agora padrao e o relogio de agora (mesma janela do AGORA fixo)', async () => {
    const { service, countAdmissao } = montar({
      abertas: 1,
      comecam: 1,
      enviado: 0,
    });
    await service.indicadores(escritorioId);
    const comAgora = montar({ abertas: 1, comecam: 1, enviado: 0 });
    await comAgora.service.indicadores(escritorioId, AGORA);
    expect(countAdmissao.mock.calls[1]).toEqual(
      comAgora.countAdmissao.mock.calls[1],
    );
  });

  it('paraConferir conta ENVIADO do escritorio em admissao aberta', async () => {
    const { service, countDocumento } = montar({
      abertas: 0,
      comecam: 0,
      enviado: 3,
    });
    const dto = await service.indicadores(escritorioId);
    expect(dto.paraConferir).toBe(3);
    expect(countDocumento).toHaveBeenCalledWith({
      where: {
        escritorioId,
        status: 'ENVIADO',
        admissao: { status: { in: ABERTAS } },
      },
    });
  });
});
