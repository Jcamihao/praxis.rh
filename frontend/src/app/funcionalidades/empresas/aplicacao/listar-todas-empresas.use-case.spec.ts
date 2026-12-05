import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import type { Empresa } from '../dominio/empresa';
import { ListarEmpresasUseCase } from './listar-empresas.use-case';
import {
  LIMITE_EMPRESAS_POR_PAGINA,
  ListarTodasEmpresasUseCase,
} from './listar-todas-empresas.use-case';

const empresa = (n: number) =>
  ({ id: 'e' + n, nome: 'Empresa ' + n }) as Empresa;

function preparar(paginas: Empresa[][], total: number) {
  const listar = vi.fn((pagina: number) =>
    Promise.resolve({ itens: paginas[pagina - 1] ?? [], total }),
  );
  TestBed.configureTestingModule({
    providers: [
      { provide: ListarEmpresasUseCase, useValue: { executar: listar } },
    ],
  });
  return { listar, caso: TestBed.inject(ListarTodasEmpresasUseCase) };
}

describe('ListarTodasEmpresasUseCase', () => {
  it('pede no máximo 50 por página, que é o teto da API', async () => {
    const { listar, caso } = preparar([[empresa(1)]], 1);
    await caso.executar();
    expect(LIMITE_EMPRESAS_POR_PAGINA).toBe(50);
    expect(listar).toHaveBeenCalledWith(1, 50);
  });

  it('junta as páginas até o total, sem truncar em 50', async () => {
    const p1 = Array.from({ length: 50 }, (_, i) => empresa(i));
    const p2 = Array.from({ length: 12 }, (_, i) => empresa(50 + i));
    const { listar, caso } = preparar([p1, p2], 62);
    const todas = await caso.executar();
    expect(todas).toHaveLength(62);
    expect(listar).toHaveBeenCalledTimes(2);
  });

  it('para quando a página vem vazia, mesmo com total maior', async () => {
    const { listar, caso } = preparar([[empresa(1)]], 99);
    expect(await caso.executar()).toHaveLength(1);
    expect(listar).toHaveBeenCalledTimes(2);
  });
});
