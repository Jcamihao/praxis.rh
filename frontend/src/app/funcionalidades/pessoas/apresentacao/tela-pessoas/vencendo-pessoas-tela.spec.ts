import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CarregarPainelPessoasUseCase } from '../../aplicacao/carregar-painel-pessoas.use-case';
import { ListarDocumentosVencendoUseCase } from '../../aplicacao/listar-documentos-vencendo.use-case';
import type { PainelPessoas } from '../../dominio/painel';
import { TelaPessoas } from './tela-pessoas';

const painelVazio: PainelPessoas = {
  contadores: {
    todos: 0,
    naEmpresa: 0,
    atrasados: 0,
    ausentes: 0,
    emFerias: 0,
  },
  areas: [],
};

const item = (extra: Record<string, unknown> = {}) => ({
  vinculoId: 'v1',
  pessoaId: 'p1',
  pessoaNome: 'Henrique Alves',
  empresaClienteId: 'e1',
  empresaNome: 'Acme Pessoas Ltda',
  documentoId: 'd1',
  tipo: 'RG_CNH',
  validade: '2026-12-18',
  diasRestantes: 1,
  situacao: 'A_VENCER',
  ...extra,
});

describe('TelaPessoas: filtro Vencendo em', () => {
  const painel = vi.fn();
  const vencendo = vi.fn();

  beforeEach(() => {
    painel.mockReset();
    vencendo.mockReset();
    painel.mockResolvedValue(painelVazio);
    TestBed.configureTestingModule({
      providers: [
        {
          provide: CarregarPainelPessoasUseCase,
          useValue: { executar: painel },
        },
        {
          provide: ListarDocumentosVencendoUseCase,
          useValue: { executar: vencendo },
        },
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { queryParamMap: convertToParamMap({}) } },
        },
      ],
    });
  });
  afterEach(() => vi.restoreAllMocks());

  async function montar() {
    const fixture = TestBed.createComponent(TelaPessoas);
    const el = fixture.nativeElement as HTMLElement;
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(el.querySelector('.chip')).not.toBeNull();
    });
    return { el, fixture };
  }

  it('os chips 15, 30 e 60 dias aparecem sob "Vencendo em"', async () => {
    const { el } = await montar();
    const chips = [...el.querySelectorAll('.chip')].map((c) =>
      c.textContent?.trim(),
    );
    expect(chips).toEqual(['15 dias', '30 dias', '60 dias']);
    expect(el.querySelector('.rotulo-vencendo')?.textContent).toContain(
      'Vencendo em',
    );
  });

  it('escolher 30 dias mostra a linha com documento, validade e a pílula', async () => {
    vencendo.mockResolvedValue({
      dias: 30,
      total: 2,
      truncado: false,
      itens: [
        item(),
        item({
          pessoaNome: 'Camila Duarte',
          tipo: 'NR35',
          validade: '2026-12-02',
          situacao: 'VENCIDO',
          documentoId: 'd2',
        }),
      ],
    });
    const { el, fixture } = await montar();
    (el.querySelectorAll('.chip')[1] as HTMLButtonElement).click();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(el.querySelectorAll('.vencimento')).toHaveLength(2);
    });
    expect(vencendo).toHaveBeenCalledWith(30);
    const linhas = [...el.querySelectorAll('.vencimento')].map((l) =>
      l.textContent?.replace(/\s+/g, ' ').trim(),
    );
    expect(linhas[0]).toContain('Henrique Alves');
    expect(linhas[0]).toContain('DocumentoRG ou CNH');
    expect(linhas[0]).toContain('Validade18/12/2026');
    expect(linhas[0]).toContain('Vence em até 30 dias');
    expect(linhas[1]).toContain('Vencido');
    expect(el.querySelector('.chip.ativo')?.textContent).toContain('30 dias');
  });

  it('lista vazia mostra a frase do vazio', async () => {
    vencendo.mockResolvedValue({
      dias: 15,
      total: 0,
      truncado: false,
      itens: [],
    });
    const { el, fixture } = await montar();
    (el.querySelectorAll('.chip')[0] as HTMLButtonElement).click();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(el.querySelector('.frase-vazio')).not.toBeNull();
    });
    expect(el.textContent).toContain('Nenhum documento vence nesse prazo.');
  });

  it('erro da lista mostra o aviso e Tentar de novo', async () => {
    vencendo.mockRejectedValueOnce({ status: 500 });
    const { el, fixture } = await montar();
    (el.querySelectorAll('.chip')[2] as HTMLButtonElement).click();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(el.querySelector('prax-aviso-erro')).not.toBeNull();
    });
    expect(el.querySelector('prax-aviso-erro')?.textContent).toContain(
      'Não deu para carregar os documentos que vencem. Tente de novo.',
    );
    expect(el.textContent).toContain('Tentar de novo');
  });
});
