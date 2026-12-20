import { BadRequestException } from '@nestjs/common';
import { AuditoriaService } from '../auditoria/auditoria.service';
import {
  PessoasCadastroService,
  filtroSituacao,
} from './pessoas-cadastro.service';
import { PessoasService } from './pessoas.service';
import type { DocumentosVencendoService } from './documentos-vencendo.service';
import type { TenantPrismaService } from '../prisma/tenant-prisma.service';

const AGORA = new Date('2026-12-04T18:00:00Z');
const ESC = '6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b';
const vencimentosFalso = {
  contagemDaPessoa: jest.fn(() =>
    Promise.resolve({ vencidos: 0, aVencer30: 0 }),
  ),
} as unknown as DocumentosVencendoService;
const USR = '0b1c2d3e-4f50-4a6b-8c7d-9e0f1a2b3c4d';

// Tx falso: so a listagem usa pessoa.findMany. Nomes "cifrados" = texto puro nesta unidade.
function montar(nomes: { id: string; nome: string }[]) {
  const findMany = jest.fn(() => nomes.map((n) => ({ ...n })));
  const tx = { pessoa: { findMany } };
  const tenant = {
    run: jest.fn((_esc: string, fn: (t: unknown) => unknown) => fn(tx)),
  };
  const auditoria = { registrar: jest.fn(() => undefined) };
  const pessoas = {
    decifrarNome: jest.fn((_e: string, _id: string, v: string) => v),
  } as unknown as PessoasService;
  const servico = new PessoasCadastroService(
    tenant as unknown as TenantPrismaService,
    auditoria as unknown as AuditoriaService,
    pessoas,
    vencimentosFalso,
  );
  return { servico, findMany, auditoria };
}

const gerar = (n: number) =>
  Array.from({ length: n }, (_, i) => ({
    id: `id-${String(i).padStart(3, '0')}`,
    nome: `Pessoa ${String(i).padStart(3, '0')}`,
  }));

describe('filtroSituacao', () => {
  it('TODOS sem empresa nao filtra', () => {
    expect(filtroSituacao('TODOS', undefined, AGORA)).toEqual({});
  });

  it('ATIVO usa vinculo sem desligamento ou com desligamento hoje/futuro', () => {
    const w = filtroSituacao('ATIVO', undefined, AGORA) as {
      vinculos: { some: { OR: unknown[] } };
    };
    expect(w.vinculos.some.OR).toEqual([
      { dataDesligamento: null },
      { dataDesligamento: { gte: new Date('2026-12-04T00:00:00Z') } },
    ]);
  });

  it('DESLIGADO exige vinculo e nenhum vinculo ativo', () => {
    const w = filtroSituacao('DESLIGADO', undefined, AGORA) as {
      AND: unknown[];
    };
    expect(w.AND).toHaveLength(2);
  });
});

describe('PessoasCadastroService.listar', () => {
  it('ordena por nome, sem acento e sem caixa, e pagina de 50', async () => {
    const { servico } = montar(gerar(120));
    const p1 = await servico.listar(ESC, { pagina: 1 });
    expect(p1.total).toBe(120);
    expect(p1.itens).toHaveLength(50);
    expect(p1.itens[0].nome).toBe('Pessoa 000');
    const p3 = await servico.listar(ESC, { pagina: 3 });
    expect(p3.itens).toHaveLength(20);
    expect(p3.pagina).toBe(3);
  });

  it('busca ignora acento e caixa; pagina alem do fim vem vazia', async () => {
    const { servico } = montar([
      { id: 'a', nome: 'José da Silva' },
      { id: 'b', nome: 'Maria Souza' },
    ]);
    const r = await servico.listar(ESC, { busca: 'JOSE' });
    expect(r).toEqual({
      itens: [{ id: 'a', nome: 'José da Silva' }],
      total: 1,
      pagina: 1,
    });
    const fora = await servico.listar(ESC, { pagina: 9 });
    expect(fora.itens).toEqual([]);
    expect(fora.total).toBe(2);
  });

  it('listagem nao grava auditoria (so o nome e decifrado)', async () => {
    const { servico, auditoria } = montar(gerar(2));
    await servico.listar(ESC, {});
    expect(auditoria.registrar).not.toHaveBeenCalled();
  });
});

describe('PessoasCadastroService.atualizar', () => {
  it('corpo sem campo de dado = 400 antes de tocar no banco', async () => {
    const { servico, findMany } = montar([]);
    await expect(servico.atualizar(ESC, USR, 'id', {})).rejects.toThrow(
      BadRequestException,
    );
    expect(findMany).not.toHaveBeenCalled();
  });

  function montarGrava() {
    const atualizarCampos = jest.fn(() => Promise.resolve());
    const tx = {
      vinculo: { findMany: jest.fn(() => []) },
      admissao: { findMany: jest.fn(() => []) },
    };
    const tenant = {
      run: jest.fn((_e: string, fn: (t: unknown) => unknown) => fn(tx)),
    };
    const auditoria = { registrar: jest.fn(() => undefined) };
    const pessoas = {
      atualizarCampos,
      ler: jest.fn(() => Promise.resolve({ id: 'p1', nome: 'Ana' })),
    } as unknown as PessoasService;
    const servico = new PessoasCadastroService(
      tenant as unknown as TenantPrismaService,
      auditoria as unknown as AuditoriaService,
      pessoas,
      vencimentosFalso,
    );
    return { servico, atualizarCampos };
  }

  it('null explicito chega ao atualizarCampos (corpo so com null nao e "nada para alterar")', async () => {
    const { servico, atualizarCampos } = montarGrava();
    await servico.atualizar(ESC, USR, 'p1', { cpf: null, telefone: null });
    expect(atualizarCampos.mock.calls[0][3]).toEqual({
      cpf: null,
      telefone: null,
    });
  });

  it('texto entra como texto, ausente fica de fora', async () => {
    const { servico, atualizarCampos } = montarGrava();
    await servico.atualizar(ESC, USR, 'p1', { nome: 'Ana', rg: null });
    expect(atualizarCampos.mock.calls[0][3]).toEqual({ nome: 'Ana', rg: null });
  });
});

describe('PessoasCadastroService: escritorioId em toda consulta', () => {
  afterEach(() => jest.restoreAllMocks());

  it('listar filtra pessoa pelo escritorio', async () => {
    const { servico, findMany } = montar(gerar(1));
    await servico.listar(ESC, {});
    const arg = findMany.mock.calls[0] as unknown as [
      { where: Record<string, unknown> },
    ];
    expect(arg[0].where.escritorioId).toBe(ESC);
  });

  it('obter filtra vinculos e admissoes pelo escritorio e grava LEU', async () => {
    const log = jest.spyOn(console, 'log').mockImplementation();
    const info = jest.spyOn(console, 'info').mockImplementation();
    const warn = jest.spyOn(console, 'warn').mockImplementation();
    const error = jest.spyOn(console, 'error').mockImplementation();
    const debug = jest.spyOn(console, 'debug').mockImplementation();
    const vinculoFindMany = jest.fn(() => []);
    const admissaoFindMany = jest.fn(() => []);
    const tx = {
      vinculo: { findMany: vinculoFindMany },
      admissao: { findMany: admissaoFindMany },
    };
    const tenant = {
      run: jest.fn((_e: string, fn: (t: unknown) => unknown) => fn(tx)),
    };
    const auditoria = { registrar: jest.fn(() => undefined) };
    const pessoas = {
      ler: jest.fn(() => ({ id: 'p1', nome: 'Ana', cpf: '52998224725' })),
    } as unknown as PessoasService;
    const servico = new PessoasCadastroService(
      tenant as unknown as TenantPrismaService,
      auditoria as unknown as AuditoriaService,
      pessoas,
      vencimentosFalso,
    );
    await servico.obter(ESC, USR, 'p1');
    const logs = [log, info, warn, error, debug].flatMap((s) => s.mock.calls);
    expect(JSON.stringify(logs)).not.toContain('52998224725');
    const v = vinculoFindMany.mock.calls[0] as unknown as [
      { where: Record<string, unknown> },
    ];
    const ad = admissaoFindMany.mock.calls[0] as unknown as [
      { where: Record<string, unknown> },
    ];
    expect(v[0].where.escritorioId).toBe(ESC);
    expect(ad[0].where.escritorioId).toBe(ESC);
    expect(auditoria.registrar).toHaveBeenCalledWith(
      tx,
      { escritorioId: ESC, usuarioId: USR },
      'LEU',
      'Pessoa',
      'p1',
    );
  });
});

describe('PessoasCadastroService.listar: teto de leitura', () => {
  it('le em lotes de 500, as mais recentes primeiro', async () => {
    const { servico, findMany } = montar(gerar(1));
    await servico.listar(ESC, {});
    const arg = findMany.mock.calls[0] as unknown as [
      { take: number; orderBy: unknown; cursor?: unknown },
    ];
    expect(arg[0].take).toBe(500);
    expect(arg[0].orderBy).toEqual([{ criadoEm: 'desc' }, { id: 'desc' }]);
    expect(arg[0].cursor).toBeUndefined();
  });
});
