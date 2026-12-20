import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  BaixarDossieDesligamentoUseCase,
  DefinirEstadoDesligamentoUseCase,
  DefinirMotivoDesligamentoUseCase,
  DefinirPagamentoDesligamentoUseCase,
  ListarDesligamentosUseCase,
  ObterDesligamentoUseCase,
} from './desligamentos.use-cases';
import { RepositorioDesligamentos } from './repositorio-desligamentos';

describe('casos de uso de desligamento', () => {
  const repo = {
    listarPainel: vi.fn(),
    obterDetalhe: vi.fn(),
    definirMotivo: vi.fn(),
    definirPagamento: vi.fn(),
    definirEstado: vi.fn(),
    baixarDossie: vi.fn(),
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [{ provide: RepositorioDesligamentos, useValue: repo }],
    });
  });

  it('cada caso de uso delega ao repositório com os mesmos argumentos', async () => {
    await TestBed.inject(ListarDesligamentosUseCase).executar('e1');
    expect(repo.listarPainel).toHaveBeenCalledWith('e1');

    await TestBed.inject(ObterDesligamentoUseCase).executar('v1');
    expect(repo.obterDetalhe).toHaveBeenCalledWith('v1');

    await TestBed.inject(DefinirMotivoDesligamentoUseCase).executar('v1', null);
    expect(repo.definirMotivo).toHaveBeenCalledWith('v1', null);

    await TestBed.inject(DefinirPagamentoDesligamentoUseCase).executar(
      'v1',
      '2027-01-10',
    );
    expect(repo.definirPagamento).toHaveBeenCalledWith('v1', '2027-01-10');

    await TestBed.inject(DefinirEstadoDesligamentoUseCase).executar(
      'v1',
      'CONCLUIDO',
    );
    expect(repo.definirEstado).toHaveBeenCalledWith('v1', 'CONCLUIDO');

    await TestBed.inject(BaixarDossieDesligamentoUseCase).executar('v1');
    expect(repo.baixarDossie).toHaveBeenCalledWith('v1');
  });
});
