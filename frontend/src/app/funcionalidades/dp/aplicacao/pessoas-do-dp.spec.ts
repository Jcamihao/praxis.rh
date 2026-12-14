import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ListarTodasEmpresasUseCase } from '../../empresas/aplicacao/listar-todas-empresas.use-case';
import { CarregarPainelPessoasUseCase } from '../../pessoas/aplicacao/carregar-painel-pessoas.use-case';
import { PessoasDoDp } from './pessoas-do-dp';

describe('PessoasDoDp', () => {
  const empresas = { executar: vi.fn() };
  const painel = { executar: vi.fn() };

  beforeEach(() => {
    vi.resetAllMocks();
    TestBed.configureTestingModule({
      providers: [
        { provide: ListarTodasEmpresasUseCase, useValue: empresas },
        { provide: CarregarPainelPessoasUseCase, useValue: painel },
      ],
    });
  });

  it('monta mapa por vínculo com a empresa de cada painel, uma chamada por empresa', async () => {
    empresas.executar.mockResolvedValue([
      { id: 'e1', nome: 'Acme' },
      { id: 'e2', nome: 'Padaria' },
    ]);
    painel.executar.mockImplementation(
      (filtro: { empresaClienteId?: string }) =>
        filtro.empresaClienteId === 'e1'
          ? {
              areas: [
                {
                  itens: [
                    {
                      vinculoId: 'v1',
                      pessoaId: 'p1',
                      nome: 'Ana',
                      cargo: 'Dev',
                    },
                  ],
                },
              ],
            }
          : {
              areas: [
                {
                  itens: [
                    {
                      vinculoId: 'v2',
                      pessoaId: 'p2',
                      nome: 'Bia',
                      cargo: 'Padeira',
                    },
                  ],
                },
              ],
            },
    );

    const mapa = await TestBed.inject(PessoasDoDp).carregar();

    expect(painel.executar).toHaveBeenCalledTimes(2);
    expect(painel.executar).toHaveBeenCalledWith({
      situacao: 'TODOS',
      empresaClienteId: 'e1',
    });
    expect(mapa.porVinculo.get('v1')).toEqual({
      pessoaId: 'p1',
      nome: 'Ana',
      cargo: 'Dev',
      empresaClienteId: 'e1',
    });
    expect(mapa.porVinculo.get('v2')?.empresaClienteId).toBe('e2');
    expect(mapa.nomeDaEmpresa.get('e2')).toBe('Padaria');
  });

  it('sem empresas devolve mapas vazios e não chama o painel', async () => {
    empresas.executar.mockResolvedValue([]);
    const mapa = await TestBed.inject(PessoasDoDp).carregar();
    expect(painel.executar).not.toHaveBeenCalled();
    expect(mapa.porVinculo.size).toBe(0);
    expect(mapa.nomeDaEmpresa.size).toBe(0);
  });
});
