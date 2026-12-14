import {
  BadRequestException,
  ConflictException,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { AuditoriaService } from '../auditoria/auditoria.service';
import { TenantPrismaService } from '../prisma/tenant-prisma.service';
import type { EstabilidadeRepositorio } from './estabilidade.repositorio';
import { AvisoPrevioRepositorio } from './aviso-previo.repositorio';
import { VinculosService } from './vinculos.service';

const ESC = '6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b';
const USR = '0b1c2d3e-4f50-4a6b-8c7d-9e0f1a2b3c4d';
const PES = '11111111-2222-4333-8444-555555555555';
const EMP = '22222222-3333-4444-8555-666666666666';
const VIN = '33333333-4444-4555-8666-777777777777';

type Modelo = Record<string, jest.Mock>;
type Tx = Record<string, Modelo> & { $queryRaw: jest.Mock };

// Tx falso: cada teste ajusta o que os findFirst devolvem (pessoa, empresa, admissao, vinculo).
function montar(achados: Partial<Record<string, unknown>> = {}) {
  const tx: Tx = {
    $queryRaw: jest.fn(() => []),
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
    vinculoAlteracao: {
      findFirst: jest.fn(() => achados.ultimaAlteracao ?? null),
      create: jest.fn(({ data }: { data: { campo: string } }) => ({
        id: `alt-${data.campo}`,
        sequencia: BigInt(1),
        criadoEm: new Date('2026-12-09T12:00:00Z'),
        ...data,
      })),
    },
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
  const estabilidade = {
    janelas: jest.fn(() => Promise.resolve([])),
    gravarExcecao: jest.fn(),
  };
  const avisos = {
    substituir: jest.fn(),
    remover: jest.fn(() => Promise.resolve(false)),
  };
  const servico = new VinculosService(
    tenant,
    auditoria as unknown as AuditoriaService,
    estabilidade as unknown as EstabilidadeRepositorio,
    avisos as unknown as AvisoPrevioRepositorio,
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
    return Object.entries(tx)
      .filter(([nome]) => !nome.startsWith('$'))
      .flatMap(([, modelo]) =>
        Object.entries(modelo as Modelo)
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
    // vinculo (atual), vinculoAlteracao (ultima vigencia do campo), updateMany e releitura.
    expect(consultas.length).toBe(4);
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
    expect(consultas.length).toBe(5);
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

describe('VinculosService.atualizar: alteracoes como evento', () => {
  const vinculoAtual = {
    id: VIN,
    pessoaId: PES,
    empresaClienteId: EMP,
    cargo: 'Analista',
    dataAdmissao: new Date('2026-06-01T00:00:00Z'),
    dataDesligamento: null,
    admissaoId: null,
    area: 'Fiscal',
    gestorVinculoId: null,
  };
  const GESTOR = '44444444-5555-4666-8777-888888888888';
  const dia = (d: string) => new Date(`${d}T00:00:00Z`);

  function gravados(tx: Tx): Record<string, unknown>[] {
    return tx.vinculoAlteracao.create.mock.calls
      .map((c) => (c as unknown[])[0] as { data: Record<string, unknown> })
      .map((c) => c.data);
  }

  // SQL do lock como o banco recebe: textos do template com ? no lugar de cada valor.
  function sqlDe(chamada: unknown[]): string {
    return (chamada[0] as TemplateStringsArray).join('?');
  }

  afterEach(() => {
    jest.useRealTimers();
  });

  it('cargo alterado grava um evento CARGO com valor anterior, novo e vigencia', async () => {
    const { servico, tx } = montar({ vinculo: vinculoAtual });
    await servico.atualizar(ESC, USR, VIN, {
      cargo: 'Pleno',
      vigenteDesde: '2026-06-02',
    });
    expect(gravados(tx)).toEqual([
      expect.objectContaining({
        escritorioId: ESC,
        vinculoId: VIN,
        campo: 'CARGO',
        valorAnterior: 'Analista',
        valorNovo: 'Pleno',
        vigenteDesde: dia('2026-06-02'),
        criadoPorId: USR,
      }),
    ]);
  });

  it('o INSERT nao manda criadoEm: o banco atribui a ordem (sequencia)', async () => {
    const { servico, tx } = montar({ vinculo: vinculoAtual });
    await servico.atualizar(ESC, USR, VIN, {
      cargo: 'Pleno',
      vigenteDesde: '2026-06-02',
    });
    expect(gravados(tx)[0]).not.toHaveProperty('criadoEm');
    expect(gravados(tx)[0]).not.toHaveProperty('sequencia');
  });

  it('tres campos alterados de uma vez geram tres eventos, na ordem CARGO, AREA, GESTOR', async () => {
    const { servico, tx } = montar({ vinculo: vinculoAtual });
    await servico.atualizar(ESC, USR, VIN, {
      cargo: 'Pleno',
      area: 'Contabil',
      gestorVinculoId: GESTOR,
      vigenteDesde: '2026-06-02',
    });
    expect(gravados(tx).map((d) => d.campo)).toEqual([
      'CARGO',
      'AREA',
      'GESTOR',
    ]);
    expect(gravados(tx)[2]).toMatchObject({
      valorAnterior: null,
      valorNovo: GESTOR,
    });
  });

  it('valor igual ao atual nao grava evento e nao da erro (auditoria segue)', async () => {
    const { servico, tx, auditoria } = montar({ vinculo: vinculoAtual });
    const r = await servico.atualizar(ESC, USR, VIN, { cargo: 'Analista' });
    expect(gravados(tx)).toEqual([]);
    expect(r.alteracoes).toEqual([]);
    expect(auditoria.registrar).toHaveBeenCalledWith(
      expect.anything(),
      { escritorioId: ESC, usuarioId: USR },
      'ALTEROU',
      'Vinculo',
      VIN,
    );
  });

  it('cargo com espacos nas pontas e igual ao atual: sem evento', async () => {
    const { servico, tx } = montar({ vinculo: vinculoAtual });
    await servico.atualizar(ESC, USR, VIN, { cargo: '  Analista  ' });
    expect(gravados(tx)).toEqual([]);
  });

  it('cargo so com diferenca de maiuscula gera evento (comparacao exata)', async () => {
    const { servico, tx } = montar({ vinculo: vinculoAtual });
    await servico.atualizar(ESC, USR, VIN, {
      cargo: 'analista',
      vigenteDesde: '2026-06-02',
    });
    expect(gravados(tx)).toEqual([
      expect.objectContaining({ campo: 'CARGO', valorNovo: 'analista' }),
    ]);
  });

  it('vigencia no futuro = 400, nada gravado', async () => {
    const { servico, tx } = montar({ vinculo: vinculoAtual });
    await expect(
      servico.atualizar(ESC, USR, VIN, {
        cargo: 'Pleno',
        vigenteDesde: '2999-01-01',
      }),
    ).rejects.toThrow(BadRequestException);
    expect(tx.vinculo.updateMany).not.toHaveBeenCalled();
    expect(gravados(tx)).toEqual([]);
  });

  it('vigencia anterior a admissao = 400', async () => {
    const { servico } = montar({ vinculo: vinculoAtual });
    await expect(
      servico.atualizar(ESC, USR, VIN, {
        cargo: 'Pleno',
        vigenteDesde: '2026-05-31',
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('vigencia anterior a ultima do mesmo campo = 422, nada gravado', async () => {
    const { servico, tx } = montar({
      vinculo: vinculoAtual,
      ultimaAlteracao: { vigenteDesde: dia('2026-06-10') },
    });
    await expect(
      servico.atualizar(ESC, USR, VIN, {
        cargo: 'Pleno',
        vigenteDesde: '2026-06-05',
      }),
    ).rejects.toThrow(UnprocessableEntityException);
    expect(tx.vinculo.updateMany).not.toHaveBeenCalled();
  });

  it('GESTOR com vigencia anterior a ultima do gestor = 422', async () => {
    const { servico, tx } = montar({
      vinculo: vinculoAtual,
      ultimaAlteracao: { vigenteDesde: dia('2026-06-10') },
    });
    await expect(
      servico.atualizar(ESC, USR, VIN, {
        gestorVinculoId: GESTOR,
        vigenteDesde: '2026-06-05',
      }),
    ).rejects.toThrow(UnprocessableEntityException);
    expect(tx.vinculo.updateMany).not.toHaveBeenCalled();
  });

  it('vigencia posterior ao desligamento do vinculo = 400', async () => {
    const { servico, tx } = montar({
      vinculo: { ...vinculoAtual, dataDesligamento: dia('2026-07-01') },
    });
    await expect(
      servico.atualizar(ESC, USR, VIN, {
        cargo: 'Pleno',
        vigenteDesde: '2026-07-02',
      }),
    ).rejects.toThrow('vigencia posterior ao desligamento');
    expect(gravados(tx)).toEqual([]);
  });

  it('vigenteDesde inexistente no calendario (2026-02-30) = 400', async () => {
    const { servico } = montar({ vinculo: vinculoAtual });
    await expect(
      servico.atualizar(ESC, USR, VIN, {
        cargo: 'Pleno',
        vigenteDesde: '2026-02-30',
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('sem vigenteDesde, o padrao e o dia de Sao Paulo: 02:00Z de 2026-12-09 = 2026-12-08', async () => {
    jest.useFakeTimers({
      now: new Date('2026-12-09T02:00:00Z'),
      doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'],
    });
    const { servico, tx } = montar({ vinculo: vinculoAtual });
    await servico.atualizar(ESC, USR, VIN, { cargo: 'Pleno' });
    expect(gravados(tx)[0].vigenteDesde).toEqual(dia('2026-12-08'));
  });

  it('sem vigenteDesde, 03:00Z de 2026-12-09 ja e 2026-12-09 em Sao Paulo', async () => {
    jest.useFakeTimers({
      now: new Date('2026-12-09T03:00:00Z'),
      doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'],
    });
    const { servico, tx } = montar({ vinculo: vinculoAtual });
    await servico.atualizar(ESC, USR, VIN, { cargo: 'Pleno' });
    expect(gravados(tx)[0].vigenteDesde).toEqual(dia('2026-12-09'));
  });

  it('falha ao gravar o evento propaga: sem auditoria e sem releitura', async () => {
    const { servico, tx, auditoria } = montar({ vinculo: vinculoAtual });
    tx.vinculoAlteracao.create.mockRejectedValueOnce(
      new Error('falha de gravacao'),
    );
    await expect(
      servico.atualizar(ESC, USR, VIN, {
        cargo: 'Pleno',
        vigenteDesde: '2026-06-02',
      }),
    ).rejects.toThrow('falha de gravacao');
    expect(auditoria.registrar).not.toHaveBeenCalled();
    expect(tx.vinculo.findFirstOrThrow).not.toHaveBeenCalled();
  });

  it('o lock e exatamente SELECT ... FOR NO KEY UPDATE filtrado por id e escritorio, antes da leitura', async () => {
    const { servico, tx } = montar({ vinculo: vinculoAtual });
    await servico.atualizar(ESC, USR, VIN, {
      cargo: 'Pleno',
      vigenteDesde: '2026-06-02',
    });
    expect(tx.$queryRaw.mock.calls).toHaveLength(1);
    expect(sqlDe(tx.$queryRaw.mock.calls[0] as unknown[])).toBe(
      'SELECT "id" FROM "Vinculo" WHERE "id" = ? AND "escritorioId" = ? FOR NO KEY UPDATE',
    );
    expect(tx.$queryRaw.mock.invocationCallOrder[0]).toBeLessThan(
      tx.vinculo.findFirst.mock.invocationCallOrder[0],
    );
  });

  it('a ultima vigencia do campo e lida em ordem (vigenteDesde, sequencia) decrescente', async () => {
    const { servico, tx } = montar({ vinculo: vinculoAtual });
    await servico.atualizar(ESC, USR, VIN, {
      cargo: 'Pleno',
      vigenteDesde: '2026-06-02',
    });
    expect(tx.vinculoAlteracao.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        orderBy: [{ vigenteDesde: 'desc' }, { sequencia: 'desc' }],
      }),
    );
  });

  it('o recibo devolve as alteracoes gravadas', async () => {
    const { servico } = montar({ vinculo: vinculoAtual });
    const r = await servico.atualizar(ESC, USR, VIN, {
      cargo: 'Pleno',
      area: 'Contabil',
      vigenteDesde: '2026-06-02',
    });
    expect(r.alteracoes).toEqual([
      expect.objectContaining({
        campo: 'CARGO',
        valorAnterior: 'Analista',
        valorNovo: 'Pleno',
        vigenteDesde: '2026-06-02',
      }),
      expect.objectContaining({
        campo: 'AREA',
        valorAnterior: 'Fiscal',
        valorNovo: 'Contabil',
        vigenteDesde: '2026-06-02',
      }),
    ]);
  });
});
