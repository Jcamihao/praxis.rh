import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CadastrarPessoaUseCase,
  CriarVinculoUseCase,
  PessoaCriadaSemVinculo,
  type EntradaCadastro,
} from './cadastro-pessoas.use-cases';
import { RepositorioCadastroPessoas } from './repositorio-cadastro-pessoas';

const vinculo = {
  empresaClienteId: 'e1',
  cargo: 'Vendedora',
  dataAdmissao: '2026-12-05',
  area: 'Comercial',
  gestorVinculoId: 'v7',
};
const entrada: EntradaCadastro = {
  nome: '  Ana Souza ',
  dados: { cpf: '39053344705', telefone: '11977332190' },
  vinculo,
  dataDesligamento: null,
};

describe('CadastrarPessoaUseCase', () => {
  const criarPessoa = vi.fn();
  const atualizarPessoa = vi.fn();
  const criarVinculo = vi.fn();
  const atualizarVinculo = vi.fn();

  beforeEach(() => {
    criarPessoa.mockReset().mockResolvedValue({ id: 'p1' });
    atualizarPessoa.mockReset().mockResolvedValue({});
    criarVinculo.mockReset().mockResolvedValue({ id: 'v1' });
    atualizarVinculo.mockReset().mockResolvedValue({});
    TestBed.configureTestingModule({
      providers: [
        {
          provide: RepositorioCadastroPessoas,
          useValue: {
            criarPessoa,
            atualizarPessoa,
            criarVinculo,
            atualizarVinculo,
          },
        },
      ],
    });
  });

  it('cria a pessoa com o nome sem espaços, grava CPF e telefone e cria o vínculo inteiro', async () => {
    const id = await TestBed.inject(CadastrarPessoaUseCase).executar(entrada);
    expect(id).toBe('p1');
    expect(criarPessoa).toHaveBeenCalledWith('Ana Souza');
    expect(atualizarPessoa).toHaveBeenCalledWith('p1', entrada.dados);
    expect(criarVinculo).toHaveBeenCalledWith('p1', vinculo);
    expect(atualizarVinculo).not.toHaveBeenCalled();
  });

  it('sem dados pessoais não chama o PATCH da pessoa', async () => {
    await TestBed.inject(CadastrarPessoaUseCase).executar({
      ...entrada,
      dados: {},
    });
    expect(atualizarPessoa).not.toHaveBeenCalled();
  });

  it('com desligamento, marca a data no vínculo recém-criado', async () => {
    await TestBed.inject(CadastrarPessoaUseCase).executar({
      ...entrada,
      dataDesligamento: '2027-03-01',
    });
    expect(atualizarVinculo).toHaveBeenCalledWith('v1', {
      dataDesligamento: '2027-03-01',
    });
  });

  it('vínculo que falha devolve o id da pessoa criada, a falha e o que já foi gravado', async () => {
    const falha = { status: 422, mensagem: 'data inválida' };
    criarVinculo.mockRejectedValue(falha);
    const resultado = TestBed.inject(CadastrarPessoaUseCase).executar(entrada);
    await expect(resultado).rejects.toBeInstanceOf(PessoaCriadaSemVinculo);
    await resultado.catch((e: PessoaCriadaSemVinculo) => {
      expect(e.pessoaId).toBe('p1');
      expect(e.falha).toBe(falha);
      expect(e.progresso).toEqual({
        pessoaId: 'p1',
        vinculoId: null,
        dadosGravados: true,
      });
    });
  });

  it('CPF recusado para o cadastro antes do vínculo e guarda o progresso', async () => {
    atualizarPessoa.mockRejectedValue({ status: 422 });
    const resultado = TestBed.inject(CadastrarPessoaUseCase).executar(entrada);
    await expect(resultado).rejects.toBeInstanceOf(PessoaCriadaSemVinculo);
    expect(criarVinculo).not.toHaveBeenCalled();
    await resultado.catch((e: PessoaCriadaSemVinculo) => {
      expect(e.progresso.dadosGravados).toBe(false);
    });
  });

  it('nova tentativa retoma do progresso: sem pessoa nem vínculo duplicados', async () => {
    await TestBed.inject(CadastrarPessoaUseCase).executar(
      { ...entrada, dataDesligamento: '2027-03-01' },
      { pessoaId: 'p9', vinculoId: 'v9', dadosGravados: true },
    );
    expect(criarPessoa).not.toHaveBeenCalled();
    expect(atualizarPessoa).not.toHaveBeenCalled();
    expect(criarVinculo).not.toHaveBeenCalled();
    expect(atualizarVinculo).toHaveBeenCalledWith('v9', {
      dataDesligamento: '2027-03-01',
    });
  });
});

describe('CriarVinculoUseCase', () => {
  const criarVinculo = vi.fn();
  const atualizarVinculo = vi.fn();

  beforeEach(() => {
    criarVinculo.mockReset().mockResolvedValue({ id: 'v1' });
    atualizarVinculo
      .mockReset()
      .mockResolvedValue({ id: 'v1', situacao: 'DESLIGADO' });
    TestBed.configureTestingModule({
      providers: [
        {
          provide: RepositorioCadastroPessoas,
          useValue: { criarVinculo, atualizarVinculo },
        },
      ],
    });
  });

  it('cria o vínculo e devolve o criado quando não há desligamento', async () => {
    const criado = await TestBed.inject(CriarVinculoUseCase).executar(
      'p1',
      vinculo,
      null,
    );
    expect(criarVinculo).toHaveBeenCalledWith('p1', vinculo);
    expect(atualizarVinculo).not.toHaveBeenCalled();
    expect(criado).toEqual({ id: 'v1' });
  });

  it('com desligamento, faz o PATCH e devolve o vínculo atualizado', async () => {
    const criado = await TestBed.inject(CriarVinculoUseCase).executar(
      'p1',
      vinculo,
      '2027-03-01',
    );
    expect(atualizarVinculo).toHaveBeenCalledWith('v1', {
      dataDesligamento: '2027-03-01',
    });
    expect(criado).toEqual({ id: 'v1', situacao: 'DESLIGADO' });
  });
});
