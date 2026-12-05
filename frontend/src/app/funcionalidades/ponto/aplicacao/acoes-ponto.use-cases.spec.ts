import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import { GravarMarcacaoPontoUseCase } from './acoes-ponto.use-cases';
import { RepositorioPonto } from './repositorio-ponto';

describe('GravarMarcacaoPontoUseCase', () => {
  it('grava como ajustada (origem AJUSTADA) e mantém a observação', async () => {
    const gravarMarcacao = vi.fn().mockResolvedValue({});
    TestBed.configureTestingModule({
      providers: [{ provide: RepositorioPonto, useValue: { gravarMarcacao } }],
    });
    await TestBed.inject(GravarMarcacaoPontoUseCase).executar(
      'v1',
      '2026-12-04',
      {
        entrada: '09:00',
        saidaIntervalo: null,
        retornoIntervalo: null,
        saida: '18:00',
        observacao: 'Esqueceu de bater',
      },
    );
    expect(gravarMarcacao).toHaveBeenCalledWith('v1', '2026-12-04', {
      entrada: '09:00',
      saidaIntervalo: null,
      retornoIntervalo: null,
      saida: '18:00',
      observacao: 'Esqueceu de bater',
      ajustada: true,
    });
  });
});
