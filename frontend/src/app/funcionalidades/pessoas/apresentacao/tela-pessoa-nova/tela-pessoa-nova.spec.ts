import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CadastrarPessoaUseCase } from '../../aplicacao/cadastro-pessoas.use-cases';
import { CarregarPainelPessoasUseCase } from '../../aplicacao/carregar-painel-pessoas.use-case';
import { ListarEmpresasUseCase } from '../../../empresas/aplicacao/listar-empresas.use-case';
import { TelaPessoaNovaService } from './tela-pessoa-nova.service';

describe('TelaPessoaNovaService', () => {
  const listar =
    vi.fn<
      (p: number, l: number) => Promise<{ itens: unknown[]; total: number }>
    >();
  const painel = vi.fn<(f: unknown) => Promise<unknown>>();
  const cadastrar = vi.fn<(nome: string, v: unknown) => Promise<string>>();

  beforeEach(() => {
    listar.mockReset();
    painel.mockReset();
    cadastrar.mockReset();
    listar.mockResolvedValue({
      itens: [{ id: 'e1', nome: 'Padaria Trigo' }],
      total: 1,
    });
    TestBed.configureTestingModule({
      providers: [
        TelaPessoaNovaService,
        provideRouter([]),
        { provide: ListarEmpresasUseCase, useValue: { executar: listar } },
        {
          provide: CarregarPainelPessoasUseCase,
          useValue: { executar: painel },
        },
        { provide: CadastrarPessoaUseCase, useValue: { executar: cadastrar } },
      ],
    });
  });

  afterEach(() => vi.restoreAllMocks());

  it('não chama a API com formulário incompleto e mostra o primeiro problema', async () => {
    const servico = TestBed.inject(TelaPessoaNovaService);
    const id = await servico.salvar();
    expect(id).toBeNull();
    expect(cadastrar).not.toHaveBeenCalled();
    expect(servico.erro()).toBe('Informe o nome da pessoa.');
  });

  it('salva pessoa com vínculo e devolve o id; área vazia vai como null', async () => {
    cadastrar.mockResolvedValue('p9');
    const servico = TestBed.inject(TelaPessoaNovaService);
    servico.definir('nome', '  Ana Souza ');
    servico.definir('empresaClienteId', 'e1');
    servico.definir('cargo', 'Vendedora');
    servico.definir('dataAdmissao', '2026-12-05');
    servico.definir('area', '   ');
    const id = await servico.salvar();
    expect(id).toBe('p9');
    expect(cadastrar).toHaveBeenCalledWith(
      'Ana Souza',
      {
        empresaClienteId: 'e1',
        cargo: 'Vendedora',
        dataAdmissao: '2026-12-05',
        area: null,
        gestorVinculoId: null,
      },
      undefined,
    );
  });

  it('pessoa criada sem vínculo avisa e guarda o id', async () => {
    const { PessoaCriadaSemVinculo } =
      await import('../../aplicacao/cadastro-pessoas.use-cases');
    cadastrar.mockRejectedValue(
      new PessoaCriadaSemVinculo('p7', {
        status: 422,
        mensagem: 'data inválida',
      }),
    );
    const servico = TestBed.inject(TelaPessoaNovaService);
    servico.definir('nome', 'Caio');
    servico.definir('empresaClienteId', 'e1');
    servico.definir('cargo', 'Auxiliar');
    await servico.salvar();
    expect(servico.pessoaSemVinculo()).toBe('p7');
    expect(servico.erro()).toBe('data inválida');
  });
});
