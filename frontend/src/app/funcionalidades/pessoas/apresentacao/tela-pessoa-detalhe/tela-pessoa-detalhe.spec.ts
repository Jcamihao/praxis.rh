import { TestBed } from '@angular/core/testing';
import {
  ActivatedRoute,
  convertToParamMap,
  provideRouter,
} from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  AtualizarDadosPessoaUseCase,
  AtualizarVinculoUseCase,
  ObterPessoaUseCase,
} from '../../aplicacao/cadastro-pessoas.use-cases';
import { CarregarPainelPessoasUseCase } from '../../aplicacao/carregar-painel-pessoas.use-case';
import { ListarEmpresasUseCase } from '../../../empresas/aplicacao/listar-empresas.use-case';
import type { DetalhePessoa, VinculoPessoa } from '../../dominio/cadastro';
import { TelaPessoaDetalhe } from './tela-pessoa-detalhe';
import { TelaPessoaDetalheService } from './tela-pessoa-detalhe.service';

const vinculo: VinculoPessoa = {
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

const detalhe = (extra: Partial<DetalhePessoa> = {}): DetalhePessoa => ({
  id: 'p1',
  nome: 'Ana Souza',
  cpf: '12345678909',
  rg: null,
  nascimento: null,
  endereco: null,
  telefone: null,
  vinculos: [vinculo],
  admissoes: [],
  ...extra,
});

describe('TelaPessoaDetalheService', () => {
  const obter = vi.fn<(id: string) => Promise<DetalhePessoa>>();
  const atualizarDados =
    vi.fn<(id: string, c: unknown) => Promise<DetalhePessoa>>();
  const atualizarVinculo =
    vi.fn<(id: string, a: unknown) => Promise<VinculoPessoa>>();
  const listar =
    vi.fn<
      (p: number, l: number) => Promise<{ itens: unknown[]; total: number }>
    >();
  const painel =
    vi.fn<(f: unknown) => Promise<{ areas: unknown[]; contadores: unknown }>>();

  beforeEach(() => {
    [obter, atualizarDados, atualizarVinculo, listar, painel].forEach((m) =>
      m.mockReset(),
    );
    listar.mockResolvedValue({ itens: [], total: 0 });
    painel.mockResolvedValue({ areas: [], contadores: {} });
    TestBed.configureTestingModule({
      providers: [
        TelaPessoaDetalheService,
        provideRouter([]),
        { provide: ObterPessoaUseCase, useValue: { executar: obter } },
        {
          provide: AtualizarDadosPessoaUseCase,
          useValue: { executar: atualizarDados },
        },
        {
          provide: AtualizarVinculoUseCase,
          useValue: { executar: atualizarVinculo },
        },
        { provide: ListarEmpresasUseCase, useValue: { executar: listar } },
        {
          provide: CarregarPainelPessoasUseCase,
          useValue: { executar: painel },
        },
      ],
    });
  });

  afterEach(() => vi.restoreAllMocks());

  it('carrega o detalhe pelo id', async () => {
    obter.mockResolvedValue(detalhe());
    const servico = TestBed.inject(TelaPessoaDetalheService);
    await servico.carregar('p1');
    expect(obter).toHaveBeenCalledWith('p1');
    expect(servico.detalhe()?.nome).toBe('Ana Souza');
  });

  it('erro 403 de módulo vira mensagem da tela', async () => {
    obter.mockRejectedValue({ status: 403, mensagem: 'x' });
    const servico = TestBed.inject(TelaPessoaDetalheService);
    await servico.carregar('p1');
    expect(servico.erro()).toBe(
      'Você não tem acesso a este módulo. Fale com o administrador.',
    );
  });

  it('salvar dados manda só o campo que mudou', async () => {
    obter.mockResolvedValue(detalhe());
    atualizarDados.mockResolvedValue(detalhe({ telefone: '11999998888' }));
    const servico = TestBed.inject(TelaPessoaDetalheService);
    await servico.carregar('p1');
    servico.iniciarEdicaoDados();
    servico.rascunhoDados.set({
      ...(servico.rascunhoDados() as object),
      telefone: '11999998888',
    } as never);
    await servico.salvarDados();
    expect(atualizarDados).toHaveBeenCalledWith('p1', {
      telefone: '11999998888',
    });
  });

  it('editar vínculo manda cargo e área vazia como null, sem tocar no resto', async () => {
    obter.mockResolvedValue(detalhe());
    atualizarVinculo.mockResolvedValue(vinculo);
    const servico = TestBed.inject(TelaPessoaDetalheService);
    await servico.carregar('p1');
    await servico.iniciarEdicaoVinculo(vinculo);
    servico.definirVinculo('cargo', 'Gerente');
    servico.definirVinculo('area', '  ');
    await servico.salvarVinculo(vinculo);
    expect(atualizarVinculo).toHaveBeenCalledWith('v1', {
      cargo: 'Gerente',
      area: null,
    });
  });

  it('data de desligamento vazia num vínculo desligado reativa (manda null)', async () => {
    const desligado: VinculoPessoa = {
      ...vinculo,
      dataDesligamento: '2026-11-30',
      situacao: 'DESLIGADO',
    };
    obter.mockResolvedValue(detalhe({ vinculos: [desligado] }));
    atualizarVinculo.mockResolvedValue(desligado);
    const servico = TestBed.inject(TelaPessoaDetalheService);
    await servico.carregar('p1');
    await servico.iniciarEdicaoVinculo(desligado);
    servico.definirVinculo('dataDesligamento', '');
    await servico.salvarVinculo(desligado);
    expect(atualizarVinculo).toHaveBeenCalledWith('v1', {
      dataDesligamento: null,
    });
  });

  it('pede as empresas em páginas de no máximo 50 (teto da API; 100 dava 400 e a tela não abria)', async () => {
    obter.mockResolvedValue(detalhe());
    const servico = TestBed.inject(TelaPessoaDetalheService);
    await servico.carregar('p1');
    expect(listar).toHaveBeenCalled();
    for (const [, limite] of listar.mock.calls)
      expect(limite).toBeLessThanOrEqual(50);
    expect(servico.erro()).toBeNull();
  });

  it('dado já salvo apagado no campo não vai à API (ela recusa null): mostra a mensagem', async () => {
    obter.mockResolvedValue(detalhe());
    const servico = TestBed.inject(TelaPessoaDetalheService);
    await servico.carregar('p1');
    servico.iniciarEdicaoDados();
    servico.rascunhoDados.set({
      ...(servico.rascunhoDados() as object),
      cpf: '',
    } as never);
    await servico.salvarDados();
    expect(atualizarDados).not.toHaveBeenCalled();
    expect(servico.erroDados()).toBe(
      'Um dado já salvo não pode ficar vazio. Troque pelo valor certo.',
    );
  });

  it('403 do vínculo mostra a mensagem de acesso, não texto da API', async () => {
    obter.mockResolvedValue(detalhe());
    atualizarVinculo.mockRejectedValue({ status: 403, mensagem: 'x' });
    const servico = TestBed.inject(TelaPessoaDetalheService);
    await servico.carregar('p1');
    await servico.iniciarEdicaoVinculo(vinculo);
    servico.definirVinculo('cargo', 'Gerente');
    await servico.salvarVinculo(vinculo);
    expect(servico.erroVinculo()).toBe(
      'Você não tem acesso a este módulo. Fale com o administrador.',
    );
  });

  it('a tela mostra o rótulo humano da admissão, nunca o código do status', async () => {
    obter.mockResolvedValue(
      detalhe({
        admissoes: [
          {
            id: 'a1',
            cargo: 'Auxiliar',
            status: 'EM_CONFERENCIA',
            dataInicio: '2026-12-15',
          },
        ],
      }),
    );
    TestBed.overrideProvider(ActivatedRoute, {
      useValue: { snapshot: { paramMap: convertToParamMap({ id: 'p1' }) } },
    });
    const fixture = TestBed.createComponent(TelaPessoaDetalhe);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const texto = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(texto).toContain('Em conferência');
    expect(texto).not.toContain('EM_CONFERENCIA');
  });
});
