import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CadastrarPessoaUseCase,
  PessoaCriadaSemVinculo,
} from './cadastro-pessoas.use-cases';
import { RepositorioCadastroPessoas } from './repositorio-cadastro-pessoas';

const vinculo = {
  empresaClienteId: 'e1',
  cargo: 'Vendedora',
  dataAdmissao: '2026-12-05',
  area: 'Comercial',
  gestorVinculoId: 'v7',
};

describe('CadastrarPessoaUseCase', () => {
  const criarPessoa = vi.fn();
  const criarVinculo = vi.fn();

  beforeEach(() => {
    criarPessoa.mockReset().mockResolvedValue({ id: 'p1' });
    criarVinculo.mockReset().mockResolvedValue({});
    TestBed.configureTestingModule({
      providers: [
        {
          provide: RepositorioCadastroPessoas,
          useValue: { criarPessoa, criarVinculo },
        },
      ],
    });
  });

  it('cria a pessoa com o nome sem espaços e depois o vínculo inteiro (área e gestor incluídos)', async () => {
    const id = await TestBed.inject(CadastrarPessoaUseCase).executar(
      '  Ana Souza ',
      vinculo,
    );
    expect(id).toBe('p1');
    expect(criarPessoa).toHaveBeenCalledWith('Ana Souza');
    expect(criarVinculo).toHaveBeenCalledWith('p1', vinculo);
  });

  it('vínculo que falha devolve o id da pessoa criada e a falha original', async () => {
    const falha = { status: 422, mensagem: 'data inválida' };
    criarVinculo.mockRejectedValue(falha);
    const resultado = TestBed.inject(CadastrarPessoaUseCase).executar(
      'Ana',
      vinculo,
    );
    await expect(resultado).rejects.toBeInstanceOf(PessoaCriadaSemVinculo);
    await resultado.catch((e: PessoaCriadaSemVinculo) => {
      expect(e.pessoaId).toBe('p1');
      expect(e.falha).toBe(falha);
    });
  });

  it('nova tentativa com a pessoa já criada só cria o vínculo, sem pessoa duplicada', async () => {
    await TestBed.inject(CadastrarPessoaUseCase).executar('Ana', vinculo, 'p9');
    expect(criarPessoa).not.toHaveBeenCalled();
    expect(criarVinculo).toHaveBeenCalledWith('p9', vinculo);
  });
});
