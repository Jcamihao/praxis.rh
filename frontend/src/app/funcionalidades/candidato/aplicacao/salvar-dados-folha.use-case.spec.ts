import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { DadosFolhaSalvos } from '../dominio/admissao-publica';
import type { FormularioFolha } from '../dominio/dados-folha';
import { RepositorioCandidato } from './repositorio-candidato';
import { SalvarDadosFolhaUseCase } from './salvar-dados-folha.use-case';

const formularioVazio: FormularioFolha = {
  pis: '',
  escolaridade: '',
  banco: { banco: '', agencia: '', conta: '', tipo: '' },
  dependentes: [],
};

const salvo: DadosFolhaSalvos = {
  pis: '12345678919',
  banco: { banco: '341', agencia: '1234', conta: '56789', tipo: 'CORRENTE' },
  dependentes: [
    {
      nome: 'Ana',
      cpf: '52998224725',
      nascimento: '2015-03-10',
      parentesco: 'FILHO',
    },
  ],
  escolaridade: 'MEDIO_COMPLETO',
};

describe('SalvarDadosFolhaUseCase', () => {
  const salvarDadosFolha = vi.fn();
  let useCase: SalvarDadosFolhaUseCase;

  beforeEach(() => {
    salvarDadosFolha.mockReset().mockResolvedValue({});
    TestBed.configureTestingModule({
      providers: [
        { provide: RepositorioCandidato, useValue: { salvarDadosFolha } },
      ],
    });
    useCase = TestBed.inject(SalvarDadosFolhaUseCase);
  });

  it('manda os blocos preenchidos normalizados', async () => {
    await useCase.executar(
      {
        pis: '123.45678.91-9',
        escolaridade: 'MEDIO_COMPLETO',
        banco: {
          banco: '341',
          agencia: '1234-5',
          conta: '12345-6',
          tipo: 'CORRENTE',
        },
        dependentes: [
          {
            nome: '  Ana  ',
            cpf: '529.982.247-25',
            nascimento: '2015-03-10',
            parentesco: 'FILHO',
          },
        ],
      },
      undefined,
    );

    expect(salvarDadosFolha).toHaveBeenCalledWith({
      pis: '12345678919',
      escolaridade: 'MEDIO_COMPLETO',
      banco: {
        banco: '341',
        agencia: '12345',
        conta: '123456',
        tipo: 'CORRENTE',
      },
      dependentes: [
        {
          nome: 'Ana',
          cpf: '52998224725',
          nascimento: '2015-03-10',
          parentesco: 'FILHO',
        },
      ],
    });
  });

  it('bloco vazio que tinha valor salvo vai como null', async () => {
    await useCase.executar(formularioVazio, salvo);

    expect(salvarDadosFolha).toHaveBeenCalledWith({
      pis: null,
      banco: null,
      dependentes: null,
      escolaridade: null,
    });
  });

  it('bloco vazio sem valor salvo fica de fora do corpo', async () => {
    await useCase.executar(formularioVazio, undefined);

    expect(salvarDadosFolha).toHaveBeenCalledWith({});
  });
});
