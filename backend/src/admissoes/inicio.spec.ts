import { AdmissoesService } from './admissoes.service';
import { TenantPrismaService } from '../prisma/tenant-prisma.service';
import { PessoasService } from '../pessoas/pessoas.service';

describe('início de admissões', () => {
  it('conta admissões, limita a fila e prioriza empresas com atrasos', async () => {
    const count = jest
      .fn()
      .mockResolvedValueOnce(10)
      .mockResolvedValueOnce(3)
      .mockResolvedValueOnce(2)
      .mockResolvedValueOnce(1)
      .mockResolvedValueOnce(1)
      .mockResolvedValueOnce(2);
    const groupBy = jest
      .fn()
      .mockResolvedValueOnce([{ status: 'COMPLETA', _count: { _all: 7 } }])
      .mockResolvedValueOnce([
        { empresaClienteId: 'a', _count: { _all: 2 } },
        { empresaClienteId: 'b', _count: { _all: 1 } },
      ])
      .mockResolvedValueOnce([{ empresaClienteId: 'b', _count: { _all: 1 } }]);
    const findMany = jest.fn().mockResolvedValue([
      {
        id: 'adm',
        pessoaId: 'p',
        cargo: 'Cargo',
        status: 'AGUARDANDO_CANDIDATO',
        dataInicio: new Date('2026-12-02T00:00:00Z'),
        empresa: { nome: 'Empresa B' },
        documentos: [],
      },
    ]);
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
    const resultado = await service.inicio(
      'escritorio',
      new Date('2026-12-03T12:00:00Z'),
    );
    expect(resultado.exportadasSemana).toBe(2);
    expect(count).toHaveBeenLastCalledWith({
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
});
