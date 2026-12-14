/* eslint-disable @typescript-eslint/require-await -- dublês assíncronos dos casos de uso */
import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ListarAdmissoesUseCase } from '../../admissoes/aplicacao/listar-admissoes.use-case';
import { NomesDasAdmissoes } from './nomes-das-admissoes';

const item = (id: string, pessoaNome: string) => ({
  id,
  pessoaNome,
  cargo: 'Analista',
  empresaNome: 'Acme',
});

describe('NomesDasAdmissoes', () => {
  const listar = vi.fn();

  beforeEach(() => {
    listar.mockReset();
    TestBed.configureTestingModule({
      providers: [
        { provide: ListarAdmissoesUseCase, useValue: { executar: listar } },
      ],
    });
  });

  it('junta completas e exportadas num mapa por id da admissão', async () => {
    listar.mockImplementation(async (filtro: { status: string }) =>
      filtro.status === 'COMPLETA'
        ? { itens: [item('a1', 'Ana')], total: 1 }
        : { itens: [item('a2', 'Beto')], total: 1 },
    );
    const mapa = await TestBed.inject(NomesDasAdmissoes).carregar();
    expect(mapa.get('a1')).toEqual({
      pessoaNome: 'Ana',
      cargo: 'Analista',
      empresaNome: 'Acme',
    });
    expect(mapa.get('a2')?.pessoaNome).toBe('Beto');
    expect(listar).toHaveBeenCalledWith(
      { status: 'COMPLETA', pagina: 1, limite: 50 },
      '',
    );
  });

  it('pede a página seguinte enquanto faltar item', async () => {
    listar.mockImplementation(
      async (filtro: { status: string; pagina: number }) => {
        if (filtro.status !== 'COMPLETA') return { itens: [], total: 0 };
        return filtro.pagina === 1
          ? { itens: [item('a1', 'Ana')], total: 2 }
          : { itens: [item('a2', 'Beto')], total: 2 };
      },
    );
    const mapa = await TestBed.inject(NomesDasAdmissoes).carregar();
    expect([...mapa.keys()]).toEqual(['a1', 'a2']);
  });
});
