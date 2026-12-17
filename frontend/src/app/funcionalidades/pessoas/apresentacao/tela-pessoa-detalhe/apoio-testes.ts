import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { vi } from 'vitest';
import { ListarEmpresasUseCase } from '../../../empresas/aplicacao/listar-empresas.use-case';
import {
  AtualizarDadosPessoaUseCase,
  AtualizarVinculoUseCase,
  CriarVinculoUseCase,
  ObterPessoaUseCase,
} from '../../aplicacao/cadastro-pessoas.use-cases';
import { CarregarPainelPessoasUseCase } from '../../aplicacao/carregar-painel-pessoas.use-case';
import {
  EstabilidadeVinculoUseCase,
  ExcecoesVinculoUseCase,
  HistoricoVinculoUseCase,
  ValoresNaDataUseCase,
} from '../../aplicacao/vinculos-pessoa.use-cases';
import type { DetalhePessoa, VinculoPessoa } from '../../dominio/cadastro';
import { TelaPessoaDetalheService } from './tela-pessoa-detalhe.service';

/** Apoio dos specs da tela Pessoa: dados de exemplo e os use-cases trocados por funções de teste. */
export const vinculoExemplo: VinculoPessoa = {
  id: 'v1',
  pessoaId: 'p1',
  empresaClienteId: 'e1',
  cargo: 'Vendedora',
  dataAdmissao: '2026-01-05',
  dataDesligamento: null,
  situacao: 'ATIVO',
  admissaoId: null,
  area: 'Comercial',
  gestorVinculoId: null,
};

export const detalheExemplo = (
  extra: Partial<DetalhePessoa> = {},
): DetalhePessoa => ({
  id: 'p1',
  nome: 'Ana Souza',
  cpf: '12345678909',
  rg: null,
  nascimento: null,
  endereco: null,
  telefone: '11984123307',
  vinculos: [vinculoExemplo],
  admissoes: [],
  ...extra,
});

export const casos = {
  obter: vi.fn<(id: string) => Promise<DetalhePessoa>>(),
  atualizarDados: vi.fn<(id: string, c: unknown) => Promise<DetalhePessoa>>(),
  atualizarVinculo: vi.fn<(id: string, a: unknown) => Promise<VinculoPessoa>>(),
  criarVinculo:
    vi.fn<
      (p: string, v: unknown, d: string | null) => Promise<VinculoPessoa>
    >(),
  listar:
    vi.fn<
      (p: number, l: number) => Promise<{ itens: unknown[]; total: number }>
    >(),
  painel:
    vi.fn<(f: unknown) => Promise<{ areas: unknown[]; contadores: unknown }>>(),
  historico: vi.fn<(id: string) => Promise<unknown[]>>(),
  estabilidade:
    vi.fn<
      (id: string) => Promise<{ emEstabilidade: boolean; janelas: unknown[] }>
    >(),
  excecoes: vi.fn<(id: string) => Promise<unknown[]>>(),
  naData: vi.fn<(id: string, data: string) => Promise<unknown>>(),
};

export function configurarTela(): void {
  for (const m of Object.values(casos)) m.mockReset();
  casos.listar.mockResolvedValue({
    itens: [{ id: 'e1', nome: 'Padaria Trigo' }],
    total: 1,
  });
  casos.painel.mockResolvedValue({ areas: [], contadores: {} });
  casos.historico.mockResolvedValue([]);
  casos.estabilidade.mockResolvedValue({ emEstabilidade: false, janelas: [] });
  casos.excecoes.mockResolvedValue([]);
  casos.naData.mockResolvedValue({
    data: '2026-03-07',
    cargo: 'Vendedora',
    area: null,
    gestorVinculoId: null,
  });
  TestBed.configureTestingModule({
    providers: [
      TelaPessoaDetalheService,
      provideRouter([]),
      { provide: ObterPessoaUseCase, useValue: { executar: casos.obter } },
      {
        provide: AtualizarDadosPessoaUseCase,
        useValue: { executar: casos.atualizarDados },
      },
      {
        provide: AtualizarVinculoUseCase,
        useValue: { executar: casos.atualizarVinculo },
      },
      {
        provide: CriarVinculoUseCase,
        useValue: { executar: casos.criarVinculo },
      },
      { provide: ListarEmpresasUseCase, useValue: { executar: casos.listar } },
      {
        provide: CarregarPainelPessoasUseCase,
        useValue: { executar: casos.painel },
      },
      {
        provide: HistoricoVinculoUseCase,
        useValue: { executar: casos.historico },
      },
      {
        provide: EstabilidadeVinculoUseCase,
        useValue: { executar: casos.estabilidade },
      },
      {
        provide: ExcecoesVinculoUseCase,
        useValue: { executar: casos.excecoes },
      },
      {
        provide: ValoresNaDataUseCase,
        useValue: { executar: casos.naData },
      },
    ],
  });
}

/** Monta o serviço já com a pessoa carregada (e o componente da seção, se vier). */
export async function carregarServico(
  detalhe: DetalhePessoa = detalheExemplo(),
): Promise<TelaPessoaDetalheService> {
  casos.obter.mockResolvedValue(detalhe);
  const servico = TestBed.inject(TelaPessoaDetalheService);
  await servico.carregar(detalhe.id);
  return servico;
}
