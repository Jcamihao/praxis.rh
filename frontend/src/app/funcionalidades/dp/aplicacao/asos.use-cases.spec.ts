import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RepositorioAsos } from './repositorio-asos';
import {
  AnexarAsoUseCase,
  AssinarAsoUseCase,
  BaixarAnexoAsoUseCase,
  ListarAsosUseCase,
  ObterAsoUseCase,
  ObterSituacaoAssinaturaAsoUseCase,
  RegistrarAsoUseCase,
} from './asos.use-cases';

describe('casos de uso de ASO', () => {
  const repositorio = {
    listar: vi.fn(),
    obter: vi.fn(),
    registrar: vi.fn(),
    anexar: vi.fn(),
    baixarAnexo: vi.fn(),
    situacaoAssinatura: vi.fn(),
    assinar: vi.fn(),
  };

  beforeEach(() => {
    vi.resetAllMocks();
    TestBed.configureTestingModule({
      providers: [{ provide: RepositorioAsos, useValue: repositorio }],
    });
  });

  it('listar repassa vínculo, tipo e janela', async () => {
    repositorio.listar.mockResolvedValue({ itens: [], ilegiveis: 0 });
    await TestBed.inject(ListarAsosUseCase).executar({ janela: '7' });
    expect(repositorio.listar).toHaveBeenCalledWith({ janela: '7' });
  });

  it('obter e registrar repassam os dados', async () => {
    repositorio.obter.mockResolvedValue({ id: 'x1' });
    await TestBed.inject(ObterAsoUseCase).executar('x1');
    expect(repositorio.obter).toHaveBeenCalledWith('x1');

    const novo = {
      vinculoId: 'v1',
      tipo: 'RETORNO' as const,
      realizadaEm: '2026-12-01',
      resultado: 'APTO' as const,
      emissor: 'Dr. X',
      corrigindoId: 'x0',
    };
    repositorio.registrar.mockResolvedValue({ id: 'x2' });
    await TestBed.inject(RegistrarAsoUseCase).executar(novo);
    expect(repositorio.registrar).toHaveBeenCalledWith(novo);
  });

  it('anexar repassa o base64; baixar devolve o blob da porta', async () => {
    repositorio.anexar.mockResolvedValue({ arquivoId: 'f1' });
    expect(
      await TestBed.inject(AnexarAsoUseCase).executar('x1', 'Zm9v'),
    ).toEqual({ arquivoId: 'f1' });
    expect(repositorio.anexar).toHaveBeenCalledWith('x1', 'Zm9v');

    const blob = new Blob(['pdf']);
    repositorio.baixarAnexo.mockResolvedValue(blob);
    expect(await TestBed.inject(BaixarAnexoAsoUseCase).executar('x1')).toBe(
      blob,
    );
  });

  it('situação e assinar repassam o hash', async () => {
    repositorio.situacaoAssinatura.mockResolvedValue({
      hashAtual: 'h',
      assinatura: null,
    });
    await TestBed.inject(ObterSituacaoAssinaturaAsoUseCase).executar('x1');
    expect(repositorio.situacaoAssinatura).toHaveBeenCalledWith('x1');

    repositorio.assinar.mockResolvedValue({ id: 's1' });
    await TestBed.inject(AssinarAsoUseCase).executar('x1', 'h');
    expect(repositorio.assinar).toHaveBeenCalledWith('x1', 'h');
  });
});
