import {
  BadRequestException,
  ConflictException,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { AuditoriaService } from '../auditoria/auditoria.service';
import { TenantPrismaService } from '../prisma/tenant-prisma.service';
import { VinculosService } from './vinculos.service';

const ESC = '6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b';
const USR = '0b1c2d3e-4f50-4a6b-8c7d-9e0f1a2b3c4d';
const PES = '11111111-2222-4333-8444-555555555555';
const EMP = '22222222-3333-4444-8555-666666666666';
const VIN = '33333333-4444-4555-8666-777777777777';

type Tx = Record<string, Record<string, jest.Mock>>;

// Tx falso: cada teste ajusta o que os findFirst devolvem (pessoa, empresa, admissao, vinculo).
function montar(achados: Partial<Record<string, unknown>> = {}) {
  const tx: Tx = {
    pessoa: {
      findFirst: jest.fn(() =>
        'pessoa' in achados ? achados.pessoa : { id: PES },
      ),
    },
    empresaCliente: {
      findFirst: jest.fn(() =>
        'empresa' in achados ? achados.empresa : { id: EMP },
      ),
    },
    admissao: { findFirst: jest.fn(() => achados.admissao ?? null) },
    vinculo: {
      findFirst: jest.fn(() => achados.vinculo ?? null),
      create: jest.fn(({ data }: { data: object }) => ({
        ...data,
        dataAdmissao: new Date('2026-06-01T00:00:00Z'),
        dataDesligamento: null,
      })),
      updateMany: jest.fn(() => ({ count: 1 })),
      findFirstOrThrow: jest.fn(() => ({
        id: VIN,
        pessoaId: PES,
        empresaClienteId: EMP,
        cargo: 'Analista',
        dataAdmissao: new Date('2026-06-01T00:00:00Z'),
        dataDesligamento: null,
        admissaoId: null,
      })),
    },
  };
  const tenant = {
    run: jest.fn((_e: string, fn: (t: unknown) => unknown) => fn(tx)),
  } as unknown as TenantPrismaService;
  const auditoria = { registrar: jest.fn(() => undefined) };
  const servico = new VinculosService(
    tenant,
    auditoria as unknown as AuditoriaService,
  );
  return { servico, tx, auditoria };
}

const novo = {
  empresaClienteId: EMP,
  cargo: 'Analista',
  dataAdmissao: '2026-06-01',
};

describe('VinculosService.criar', () => {
  it('cria com situacao ATIVO e grava CRIOU Vinculo', async () => {
    const { servico, auditoria } = montar();
    const r = await servico.criar(ESC, USR, PES, novo);
    expect(r.situacao).toBe('ATIVO');
    expect(auditoria.registrar).toHaveBeenCalledWith(
      expect.anything(),
      { escritorioId: ESC, usuarioId: USR },
      'CRIOU',
      'Vinculo',
      expect.any(String),
    );
  });

  it('ja existe vinculo ativo na mesma empresa = 409', async () => {
    const { servico } = montar({ vinculo: { id: VIN } });
    await expect(servico.criar(ESC, USR, PES, novo)).rejects.toThrow(
      ConflictException,
    );
  });

  it('pessoa ou empresa ausente no escritorio = 404 generico', async () => {
    const { servico } = montar({ pessoa: null });
    await expect(servico.criar(ESC, USR, PES, novo)).rejects.toThrow(
      NotFoundException,
    );
  });

  it('admissao de outra pessoa ou empresa = 422', async () => {
    const { servico } = montar({
      admissao: { pessoaId: 'outra', empresaClienteId: EMP },
    });
    await expect(
      servico.criar(ESC, USR, PES, { ...novo, admissaoId: VIN }),
    ).rejects.toThrow(UnprocessableEntityException);
  });

  it('admissao que ja gerou vinculo = 409', async () => {
    const { servico, tx } = montar({
      admissao: { pessoaId: PES, empresaClienteId: EMP },
    });
    tx.vinculo.findFirst.mockResolvedValueOnce({ id: VIN });
    await expect(
      servico.criar(ESC, USR, PES, { ...novo, admissaoId: VIN }),
    ).rejects.toThrow(ConflictException);
  });

  it('data inexistente = 400', async () => {
    const { servico } = montar();
    await expect(
      servico.criar(ESC, USR, PES, { ...novo, dataAdmissao: '2026-02-30' }),
    ).rejects.toThrow(BadRequestException);
  });
});

describe('VinculosService.atualizar', () => {
  const existente = {
    id: VIN,
    pessoaId: PES,
    empresaClienteId: EMP,
    cargo: 'Analista',
    dataAdmissao: new Date('2026-06-01T00:00:00Z'),
    dataDesligamento: null,
    admissaoId: null,
  };

  it('corpo vazio = 400', async () => {
    const { servico } = montar({ vinculo: existente });
    await expect(servico.atualizar(ESC, USR, VIN, {})).rejects.toThrow(
      BadRequestException,
    );
  });

  it('desligamento antes da admissao = 422', async () => {
    const { servico } = montar({ vinculo: existente });
    await expect(
      servico.atualizar(ESC, USR, VIN, { dataDesligamento: '2026-05-31' }),
    ).rejects.toThrow(UnprocessableEntityException);
  });

  it('reativar com outro ativo na mesma empresa = 409', async () => {
    const { servico } = montar({
      vinculo: {
        ...existente,
        dataDesligamento: new Date('2026-07-01T00:00:00Z'),
      },
    });
    await expect(
      servico.atualizar(ESC, USR, VIN, { dataDesligamento: null }),
    ).rejects.toThrow(ConflictException);
  });

  it('vinculo de outro escritorio (nao achado) = 404', async () => {
    const { servico } = montar({ vinculo: null });
    await expect(
      servico.atualizar(ESC, USR, VIN, { cargo: 'Gerente' }),
    ).rejects.toThrow(NotFoundException);
  });
});

// Defesa em profundidade: alem da RLS, toda consulta do service filtra por escritorioId.
describe('VinculosService: escritorioId em toda consulta', () => {
  function todasConsultas(tx: Tx): { where?: Record<string, unknown> }[] {
    return Object.values(tx).flatMap((modelo) =>
      Object.entries(modelo)
        .filter(([metodo]) => metodo !== 'create')
        .flatMap(([, fn]) =>
          fn.mock.calls.map(
            (c) => (c as unknown[])[0] as { where?: Record<string, unknown> },
          ),
        ),
    );
  }

  it('criar (com admissao) filtra pessoa, empresa, admissao e vinculo pelo escritorio', async () => {
    const { servico, tx } = montar({
      admissao: { pessoaId: PES, empresaClienteId: EMP },
    });
    await servico.criar(ESC, USR, PES, { ...novo, admissaoId: VIN });
    const consultas = todasConsultas(tx);
    expect(consultas.length).toBeGreaterThanOrEqual(5);
    for (const c of consultas) expect(c.where?.escritorioId).toBe(ESC);
  });

  it('atualizar filtra leitura, update e releitura pelo escritorio', async () => {
    const { servico, tx } = montar({
      vinculo: {
        id: VIN,
        pessoaId: PES,
        empresaClienteId: EMP,
        cargo: 'A',
        dataAdmissao: new Date('2026-06-01T00:00:00Z'),
        dataDesligamento: null,
        admissaoId: null,
      },
    });
    await servico.atualizar(ESC, USR, VIN, { cargo: 'Novo' });
    const consultas = todasConsultas(tx);
    expect(consultas.length).toBe(3);
    for (const c of consultas) expect(c.where?.escritorioId).toBe(ESC);
  });

  it('atualizar com gestor: a consulta do gestor tambem filtra pelo escritorio', async () => {
    const GESTOR = '44444444-5555-4666-8777-888888888888';
    const { servico, tx } = montar({
      vinculo: {
        id: VIN,
        pessoaId: PES,
        empresaClienteId: EMP,
        cargo: 'A',
        dataAdmissao: new Date('2026-06-01T00:00:00Z'),
        dataDesligamento: null,
        admissaoId: null,
      },
    });
    await servico.atualizar(ESC, USR, VIN, { gestorVinculoId: GESTOR });
    const consultas = todasConsultas(tx);
    expect(consultas.length).toBe(4);
    for (const c of consultas) expect(c.where?.escritorioId).toBe(ESC);
    expect((tx.vinculo.findFirst.mock.calls[1] as unknown[])[0]).toMatchObject({
      where: { id: GESTOR, escritorioId: ESC },
    });
  });
});

describe('VinculosService.criar: admissao de outra empresa', () => {
  it('admissao da mesma pessoa mas de outra empresa = 422', async () => {
    const { servico } = montar({
      admissao: {
        pessoaId: PES,
        empresaClienteId: '99999999-9999-4999-8999-999999999999',
      },
    });
    await expect(
      servico.criar(ESC, USR, PES, { ...novo, admissaoId: VIN }),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);
  });
});
