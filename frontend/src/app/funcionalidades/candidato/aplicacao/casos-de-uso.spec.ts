import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type {
  AdmissaoPublica,
  DadosPessoais,
} from '../dominio/admissao-publica';
import { AbrirAdmissaoUseCase } from './abrir-admissao.use-case';
import { EnviarDocumentoUseCase } from './enviar-documento.use-case';
import { RepositorioCandidato } from './repositorio-candidato';
import { SalvarDadosUseCase } from './salvar-dados.use-case';

const admissao = {} as AdmissaoPublica;

describe('casos de uso do candidato', () => {
  const repositorio = {
    abrir: vi.fn(() => Promise.resolve(admissao)),
    salvarDados: vi.fn(() => Promise.resolve(admissao)),
    enviarDocumento: vi.fn(() => Promise.resolve(admissao)),
  };

  beforeEach(() => {
    vi.clearAllMocks();
    TestBed.configureTestingModule({
      providers: [{ provide: RepositorioCandidato, useValue: repositorio }],
    });
  });

  it('abrir devolve a admissão do repositório', async () => {
    await expect(TestBed.inject(AbrirAdmissaoUseCase).executar()).resolves.toBe(
      admissao,
    );
    expect(repositorio.abrir).toHaveBeenCalledOnce();
  });

  it('salvar dados manda o CPF só com dígitos e não manda o nome', async () => {
    const dados: DadosPessoais = {
      cpf: '529.982.247-25',
      rg: '12.345.678-9',
      nascimento: '1990-05-17',
      endereco: 'Rua Exemplo, 100',
      telefone: '(11) 99999-0000',
    };

    await TestBed.inject(SalvarDadosUseCase).executar(dados);

    expect(repositorio.salvarDados).toHaveBeenCalledWith({
      ...dados,
      cpf: '52998224725',
    });
  });

  it('enviar documento repassa tipo e arquivo', async () => {
    const arquivo = new File(['%PDF-1.4'], 'rg.pdf', {
      type: 'application/pdf',
    });

    await TestBed.inject(EnviarDocumentoUseCase).executar('RG_CNH', arquivo);

    expect(repositorio.enviarDocumento).toHaveBeenCalledWith('RG_CNH', arquivo);
  });
});
