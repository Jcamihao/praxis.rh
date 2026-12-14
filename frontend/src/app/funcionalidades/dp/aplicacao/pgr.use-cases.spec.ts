import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ListarTodasEmpresasUseCase } from '../../empresas/aplicacao/listar-todas-empresas.use-case';
import { RepositorioPgr } from './repositorio-pgr';
import {
  AssinarPgrUseCase,
  AtualizarPgrUseCase,
  CarregarPgrDasEmpresasUseCase,
  ListarPgrUseCase,
  ObterPgrUseCase,
  ObterSituacaoAssinaturaPgrUseCase,
  RegistrarPgrUseCase,
} from './pgr.use-cases';

describe('casos de uso de PGR', () => {
  const repositorio = {
    listar: vi.fn(),
    registrar: vi.fn(),
    atualizar: vi.fn(),
    situacaoAssinatura: vi.fn(),
    assinar: vi.fn(),
  };

  beforeEach(() => {
    vi.resetAllMocks();
    TestBed.configureTestingModule({
      providers: [{ provide: RepositorioPgr, useValue: repositorio }],
    });
  });

  it('listar repassa a empresa', async () => {
    repositorio.listar.mockResolvedValue({ itens: [], ilegiveis: 0 });
    await TestBed.inject(ListarPgrUseCase).executar('e1');
    expect(repositorio.listar).toHaveBeenCalledWith('e1');
  });

  it('registrar e atualizar repassam os dados', async () => {
    const novo = {
      empresaClienteId: 'e1',
      risco: 'GRAU_1' as const,
      agentes: 'Nenhum',
    };
    repositorio.registrar.mockResolvedValue({ id: 'p1' });
    await TestBed.inject(RegistrarPgrUseCase).executar(novo);
    expect(repositorio.registrar).toHaveBeenCalledWith(novo);

    repositorio.atualizar.mockResolvedValue({ id: 'p1' });
    await TestBed.inject(AtualizarPgrUseCase).executar('p1', {
      risco: 'GRAU_2',
    });
    expect(repositorio.atualizar).toHaveBeenCalledWith('p1', {
      risco: 'GRAU_2',
    });
  });

  it('situação e assinar repassam o id e o hash', async () => {
    repositorio.situacaoAssinatura.mockResolvedValue({
      hashAtual: 'h',
      assinatura: null,
    });
    await TestBed.inject(ObterSituacaoAssinaturaPgrUseCase).executar('p1');
    expect(repositorio.situacaoAssinatura).toHaveBeenCalledWith('p1');

    repositorio.assinar.mockResolvedValue({ id: 's1' });
    await TestBed.inject(AssinarPgrUseCase).executar('p1', 'h');
    expect(repositorio.assinar).toHaveBeenCalledWith('p1', 'h');
  });
});

describe('PGR das empresas', () => {
  const repositorio = { listar: vi.fn() };
  const empresas = {
    executar: vi.fn(async () =>
      Promise.resolve([
        { id: 'e1', nome: 'Acme' },
        { id: 'e2', nome: 'Padaria' },
      ]),
    ),
  };
  const pgr = (id: string, empresaClienteId: string) => ({
    id,
    empresaClienteId,
    cargo: null,
    risco: 'GRAU_1',
    agentes: 'x',
    atualizadoEm: '2026-12-01T10:00:00.000Z',
  });

  beforeEach(() => {
    vi.resetAllMocks();
    empresas.executar.mockResolvedValue([
      { id: 'e1', nome: 'Acme' },
      { id: 'e2', nome: 'Padaria' },
    ]);
    TestBed.configureTestingModule({
      providers: [
        { provide: RepositorioPgr, useValue: repositorio },
        { provide: ListarTodasEmpresasUseCase, useValue: empresas },
      ],
    });
  });

  it('junta as listas de todas as empresas e soma os ilegíveis', async () => {
    repositorio.listar.mockImplementation((id: string) =>
      Promise.resolve({ itens: [pgr('p-' + id, id)], ilegiveis: 1 }),
    );
    const r = await TestBed.inject(CarregarPgrDasEmpresasUseCase).executar();
    expect(r.itens.map((i) => i.id)).toEqual(['p-e1', 'p-e2']);
    expect(r.ilegiveis).toBe(2);
    expect(r.nomeDaEmpresa.get('e2')).toBe('Padaria');
    expect(r.empresasComFalha).toBe(0);
  });

  it('falha em uma empresa é contada e as outras valem', async () => {
    repositorio.listar.mockImplementation((id: string) =>
      id === 'e1'
        ? Promise.reject(new Error('falha'))
        : Promise.resolve({ itens: [pgr('p2', 'e2')], ilegiveis: 0 }),
    );
    const r = await TestBed.inject(CarregarPgrDasEmpresasUseCase).executar();
    expect(r.itens).toHaveLength(1);
    expect(r.empresasComFalha).toBe(1);
  });

  it('falha em todas as empresas propaga o erro', async () => {
    repositorio.listar.mockRejectedValue({ status: 503 });
    await expect(
      TestBed.inject(CarregarPgrDasEmpresasUseCase).executar(),
    ).rejects.toEqual({ status: 503 });
  });

  it('sem empresas devolve lista vazia', async () => {
    empresas.executar.mockResolvedValue([]);
    const r = await TestBed.inject(CarregarPgrDasEmpresasUseCase).executar();
    expect(r).toMatchObject({ itens: [], empresasComFalha: 0 });
  });

  it('obter começa pela empresa indicada e para ao achar', async () => {
    repositorio.listar.mockImplementation((id: string) =>
      Promise.resolve({ itens: [pgr('alvo', id)], ilegiveis: 0 }),
    );
    const r = await TestBed.inject(ObterPgrUseCase).executar('alvo', 'e2');
    expect(r?.empresa).toBe('Padaria');
    expect(repositorio.listar).toHaveBeenCalledTimes(1);
    expect(repositorio.listar).toHaveBeenCalledWith('e2');
  });

  it('obter procura nas demais empresas e devolve null se não existe', async () => {
    repositorio.listar.mockImplementation((id: string) =>
      Promise.resolve({
        itens: id === 'e2' ? [pgr('alvo', 'e2')] : [],
        ilegiveis: 0,
      }),
    );
    const achou = await TestBed.inject(ObterPgrUseCase).executar('alvo');
    expect(achou?.pgr.id).toBe('alvo');
    const nao = await TestBed.inject(ObterPgrUseCase).executar('outro');
    expect(nao).toBeNull();
  });
});
