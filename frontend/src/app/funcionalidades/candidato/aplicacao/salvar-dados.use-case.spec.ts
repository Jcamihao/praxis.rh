import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { DadosPessoais } from '../dominio/admissao-publica';
import { RepositorioCandidato } from './repositorio-candidato';
import { SalvarDadosUseCase } from './salvar-dados.use-case';

describe('SalvarDadosUseCase', () => {
  const salvarDados = vi.fn();
  let useCase: SalvarDadosUseCase;

  beforeEach(() => {
    salvarDados.mockReset().mockResolvedValue({});
    TestBed.configureTestingModule({
      providers: [{ provide: RepositorioCandidato, useValue: { salvarDados } }],
    });
    useCase = TestBed.inject(SalvarDadosUseCase);
  });

  it('manda rg e endereço sem espaços nas pontas e o CPF só com dígitos', async () => {
    const dados: DadosPessoais = {
      cpf: '529.982.247-25',
      rg: '  12.345.678-9 ',
      nascimento: '1990-05-17',
      endereco: '\tRua Exemplo, 100  ',
      telefone: '(11) 99999-0000',
    };

    await useCase.executar(dados);

    expect(salvarDados).toHaveBeenCalledWith({
      cpf: '52998224725',
      rg: '12.345.678-9',
      nascimento: '1990-05-17',
      endereco: 'Rua Exemplo, 100',
      telefone: '(11) 99999-0000',
    });
  });
});
