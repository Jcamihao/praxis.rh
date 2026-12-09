import { AdmissoesService } from './admissoes.service';
import { TenantPrismaService } from '../prisma/tenant-prisma.service';
import { PessoasService } from '../pessoas/pessoas.service';

const DIA = 24 * 60 * 60 * 1000;
const AGORA = new Date('2026-12-03T12:00:00.000Z');
const FILA = [
  {
    id: 'adm',
    pessoaId: 'p',
    cargo: 'Cargo',
    status: 'AGUARDANDO_CANDIDATO',
    dataInicio: new Date('2026-12-02T00:00:00Z'),
    empresa: { nome: 'Empresa B' },
    documentos: [],
  },
];
const CONCLUIDAS = [
  {
    criadoEm: new Date(AGORA.getTime() - 2 * DIA),
    completaEm: AGORA,
  },
];

describe('início de admissões', () => {
  it('conta admissões, limita a fila e prioriza empresas com atrasos', async () => {
    const count = jest
      .fn()
      .mockResolvedValueOnce(10)
      .mockResolvedValueOnce(3)
      .mockResolvedValueOnce(2)
      .mockResolvedValueOnce(1)
      .mockResolvedValueOnce(1)
      .mockResolvedValueOnce(2)
      .mockResolvedValueOnce(4);
    const groupBy = jest
      .fn()
      .mockResolvedValueOnce([{ status: 'COMPLETA', _count: { _all: 7 } }])
      .mockResolvedValueOnce([
        { empresaClienteId: 'a', _count: { _all: 2 } },
        { empresaClienteId: 'b', _count: { _all: 1 } },
      ])
      .mockResolvedValueOnce([{ empresaClienteId: 'b', _count: { _all: 1 } }]);
    const findMany = jest.fn((args: { where: { completaEm?: unknown } }) =>
      Promise.resolve(args.where.completaEm ? CONCLUIDAS : FILA),
    );
    const tx = {
      admissao: { count, groupBy, findMany },
      empresaCliente: {
        findMany: jest.fn().mockResolvedValue([
          { id: 'a', nome: 'Empresa A' },
          { id: 'b', nome: 'Empresa B' },
        ]),
      },
    };
    const tenant = {
      run: jest.fn((_id: string, fn: (tx: unknown) => unknown) => fn(tx)),
    } as unknown as TenantPrismaService;
    const pessoas = {
      lerNomes: jest.fn().mockResolvedValue(new Map([['p', 'Pessoa']])),
    } as unknown as PessoasService;
    const service = new AdmissoesService(
      tenant,
      {} as never,
      {} as never,
      pessoas,
      {} as never,
    );
    const resultado = await service.inicio('escritorio', AGORA);
    expect(resultado.exportadasSemana).toBe(2);
    expect(count).toHaveBeenNthCalledWith(6, {
      where: {
        escritorioId: 'escritorio',
        status: 'EXPORTADA',
        exportadoEm: {
          gte: new Date('2026-11-30T03:00:00Z'),
          lt: new Date('2026-12-07T03:00:00Z'),
        },
      },
    });
    expect(resultado.indicadores).toEqual({
      abertas: 3,
      comecamEm7Dias: 2,
      comDocumentoParaConferir: 1,
      atrasadas: 1,
      tempoMedianoDias: 2,
      semAbrirLink: 4,
    });
    expect(resultado.fila[0]).toMatchObject({
      pessoaNome: 'Pessoa',
      diasAteInicio: -1,
    });
    expect(resultado.empresas.map((e) => e.id)).toEqual(['b', 'a']);
    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          escritorioId: 'escritorio',
          status: { in: ['AGUARDANDO_CANDIDATO', 'EM_CONFERENCIA'] },
        },
        take: 8,
      }),
    );
  });

  it('tempo: janela de 30 dias terminando agora, teto de 2000, so do escritorio', async () => {
    const findMany = jest.fn().mockResolvedValue([]);
    const count = jest.fn().mockResolvedValue(0);
    const tx = {
      admissao: { count, groupBy: jest.fn().mockResolvedValue([]), findMany },
      documentoEnviado: { count: jest.fn().mockResolvedValue(0) },
      empresaCliente: { findMany: jest.fn().mockResolvedValue([]) },
    };
    const tenant = {
      run: jest.fn((_id: string, fn: (tx: unknown) => unknown) => fn(tx)),
    } as unknown as TenantPrismaService;
    const pessoas = {
      lerNomes: jest.fn().mockResolvedValue(new Map()),
    } as unknown as PessoasService;
    const service = new AdmissoesService(
      tenant,
      {} as never,
      {} as never,
      pessoas,
      {} as never,
    );
    const resultado = await service.inicio('escritorio', AGORA);
    expect(resultado.indicadores.tempoMedianoDias).toBeNull();
    expect(findMany).toHaveBeenCalledWith({
      where: {
        escritorioId: 'escritorio',
        completaEm: {
          gte: new Date(AGORA.getTime() - 30 * DIA),
          lte: AGORA,
        },
      },
      orderBy: { completaEm: 'desc' },
      take: 2000,
      select: { criadoEm: true, completaEm: true },
    });
    expect(count).toHaveBeenLastCalledWith({
      where: {
        escritorioId: 'escritorio',
        status: 'AGUARDANDO_CANDIDATO',
        criadoEm: { lt: new Date(AGORA.getTime() - 3 * DIA) },
        links: {
          none: {
            OR: [
              { usadoEm: { not: null } },
              { criadoEm: { gte: new Date(AGORA.getTime() - 3 * DIA) } },
            ],
          },
        },
      },
    });
  });
});
