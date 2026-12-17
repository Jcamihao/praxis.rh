import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CarregarPainelPessoasUseCase } from '../../aplicacao/carregar-painel-pessoas.use-case';
import { ListarDocumentosVencendoUseCase } from '../../aplicacao/listar-documentos-vencendo.use-case';
import type { DocumentoVencendo } from '../../dominio/documentos-vencendo';
import { TelaPessoasService } from './tela-pessoas.service';

const item = (extra: Partial<DocumentoVencendo> = {}): DocumentoVencendo => ({
  vinculoId: 'v1',
  pessoaId: 'p1',
  pessoaNome: 'Henrique Alves',
  empresaClienteId: 'e1',
  empresaNome: 'Acme Pessoas Ltda',
  documentoId: 'd1',
  tipo: 'CNH',
  validade: '2026-12-18',
  diasRestantes: 1,
  situacao: 'A_VENCER',
  ...extra,
});

describe('TelaPessoasService: filtro Vencendo em', () => {
  const painel = vi.fn();
  const vencendo = vi.fn();

  beforeEach(() => {
    painel.mockReset();
    vencendo.mockReset();
    painel.mockResolvedValue({
      areas: [],
      contadores: {
        todos: 0,
        naEmpresa: 0,
        atrasados: 0,
        ausentes: 0,
        emFerias: 0,
      },
    });
    TestBed.configureTestingModule({
      providers: [
        TelaPessoasService,
        {
          provide: CarregarPainelPessoasUseCase,
          useValue: { executar: painel },
        },
        {
          provide: ListarDocumentosVencendoUseCase,
          useValue: { executar: vencendo },
        },
      ],
    });
  });
  afterEach(() => vi.restoreAllMocks());

  it('sem filtro não chama a lista de vencendo', () => {
    TestBed.inject(TelaPessoasService);
    expect(vencendo).not.toHaveBeenCalled();
  });

  it('escolher o prazo carrega a lista com os dias e guarda o resultado', async () => {
    vencendo.mockResolvedValue({
      dias: 30,
      total: 1,
      truncado: false,
      itens: [item()],
    });
    const servico = TestBed.inject(TelaPessoasService);
    await servico.filtrarVencendo(30);
    expect(vencendo).toHaveBeenCalledWith(30);
    expect(servico.vencendoEm()).toBe(30);
    expect(servico.vencendo()?.itens[0].pessoaNome).toBe('Henrique Alves');
    expect(servico.carregandoVencendo()).toBe(false);
  });

  it('enquanto carrega, o estado de carregamento fica ligado', async () => {
    let liberar: (valor: unknown) => void = () => undefined;
    vencendo.mockReturnValue(new Promise((r) => (liberar = r)));
    const servico = TestBed.inject(TelaPessoasService);
    const pendente = servico.filtrarVencendo(15);
    expect(servico.carregandoVencendo()).toBe(true);
    liberar({ dias: 15, total: 0, truncado: false, itens: [] });
    await pendente;
    expect(servico.carregandoVencendo()).toBe(false);
    expect(servico.vencendo()?.itens).toEqual([]);
  });

  it('erro da lista mostra a mensagem e não guarda lista antiga', async () => {
    vencendo.mockRejectedValue({ status: 500 });
    const servico = TestBed.inject(TelaPessoasService);
    await servico.filtrarVencendo(60);
    expect(servico.erroVencendo()).toBe(
      'Não deu para carregar os documentos que vencem. Tente de novo.',
    );
    expect(servico.vencendo()).toBeNull();
  });

  it('escolher uma situação de novo volta ao painel e limpa o filtro de vencendo', async () => {
    vencendo.mockResolvedValue({
      dias: 30,
      total: 0,
      truncado: false,
      itens: [],
    });
    const servico = TestBed.inject(TelaPessoasService);
    await servico.filtrarVencendo(30);
    await servico.mudarSituacao('ATRASADO');
    expect(servico.vencendoEm()).toBeNull();
    expect(painel).toHaveBeenCalledWith({ situacao: 'ATRASADO' });
  });
});
