import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ErroValidacao } from '../dominio/erro-validacao';
import { CriarEmpresaUseCase } from './criar-empresa.use-case';
import { RepositorioEmpresas } from './repositorio-empresas';
import { SalvarModeloUseCase } from './salvar-modelo.use-case';

describe('casos de uso de empresas', () => {
  const repositorio = {
    listar: vi.fn(),
    obter: vi.fn(),
    criar: vi.fn(),
    modelo: vi.fn(),
    salvarModelo: vi.fn(),
  };

  beforeEach(() => {
    vi.clearAllMocks();
    TestBed.configureTestingModule({
      providers: [{ provide: RepositorioEmpresas, useValue: repositorio }],
    });
  });

  describe('CriarEmpresaUseCase', () => {
    it('não chama o repositório com dados inválidos', async () => {
      const criar = TestBed.inject(CriarEmpresaUseCase);

      await expect(
        criar.executar({ nome: '', cnpj: '11222333000181' }),
      ).rejects.toBeInstanceOf(ErroValidacao);
      expect(repositorio.criar).not.toHaveBeenCalled();
    });

    it('envia nome aparado e CNPJ só com dígitos', async () => {
      repositorio.criar.mockResolvedValue({ id: 'e1' });
      const criar = TestBed.inject(CriarEmpresaUseCase);

      await criar.executar({ nome: ' Acme Ltda ', cnpj: '11.222.333/0001-81' });

      expect(repositorio.criar).toHaveBeenCalledWith({
        nome: 'Acme Ltda',
        cnpj: '11222333000181',
      });
    });
  });

  describe('SalvarModeloUseCase', () => {
    it('recusa modelo com 21 itens antes de chamar o servidor', async () => {
      const salvar = TestBed.inject(SalvarModeloUseCase);
      const itens = Array.from({ length: 21 }, (_, i) => ({
        tipo: `DOC_${i}`,
        obrigatorio: false,
      }));

      await expect(salvar.executar('e1', itens)).rejects.toThrow(
        'O modelo aceita no máximo 20 itens.',
      );
      expect(repositorio.salvarModelo).not.toHaveBeenCalled();
    });

    it('salva e devolve a lista do servidor', async () => {
      const itens = [{ tipo: 'CPF', obrigatorio: true }];
      repositorio.salvarModelo.mockResolvedValue(itens);
      const salvar = TestBed.inject(SalvarModeloUseCase);

      await expect(salvar.executar('e1', itens)).resolves.toEqual(itens);
      expect(repositorio.salvarModelo).toHaveBeenCalledWith('e1', itens);
    });
  });
});
