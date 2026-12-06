import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CarregarPainelPessoasUseCase } from '../../aplicacao/carregar-painel-pessoas.use-case';
import type { FiltroPainel, PainelPessoas } from '../../dominio/painel';
import { TelaPessoas } from './tela-pessoas';

const painel: PainelPessoas = {
  contadores: {
    todos: 2,
    naEmpresa: 1,
    atrasados: 0,
    ausentes: 1,
    emFerias: 0,
  },
  areas: [
    {
      area: 'Comercial',
      total: 2,
      naEmpresa: 1,
      itens: [
        {
          pessoaId: 'p1',
          vinculoId: 'v1',
          nome: 'Ana Souza',
          cargo: 'Vendedora',
          situacaoDia: 'PRESENTE',
          entrada: '08:00',
          atrasoMin: 0,
          dataAdmissao: '2026-01-05',
          gestor: null,
          saldoFeriasDias: null,
          bancoHorasMin: null,
        },
        {
          pessoaId: 'p2',
          vinculoId: 'v2',
          nome: 'Caio Lima',
          cargo: 'Auxiliar',
          situacaoDia: 'AUSENTE',
          entrada: null,
          atrasoMin: 0,
          dataAdmissao: '2026-02-01',
          gestor: null,
          saldoFeriasDias: null,
          bancoHorasMin: null,
        },
      ],
    },
  ],
};

describe('TelaPessoas', () => {
  const executar = vi.fn<(filtro: FiltroPainel) => Promise<PainelPessoas>>();

  const montar = async (query: Record<string, string> = {}) => {
    TestBed.overrideProvider(ActivatedRoute, {
      useValue: { snapshot: { queryParamMap: convertToParamMap(query) } },
    });
    const fixture = TestBed.createComponent(TelaPessoas);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const elemento = fixture.nativeElement as HTMLElement;
    return {
      elemento,
      fixture,
      botao: (rotulo: string) =>
        [...elemento.querySelectorAll('button')].find((b) =>
          (b.textContent ?? '').trim().startsWith(rotulo),
        ),
      query,
    };
  };

  beforeEach(() => {
    executar.mockReset();
    TestBed.configureTestingModule({
      providers: [
        { provide: CarregarPainelPessoasUseCase, useValue: { executar } },
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { queryParamMap: convertToParamMap({}) } },
        },
      ],
    });
  });

  afterEach(() => vi.restoreAllMocks());

  it('carrega com filtro TODOS e agrupa por área com contadores', async () => {
    executar.mockResolvedValue(painel);
    const { elemento } = await montar();
    expect(executar).toHaveBeenCalledWith({ situacao: 'TODOS' });
    expect(elemento.textContent).toContain('Comercial');
    expect(elemento.textContent).toContain('2 pessoas · 1 na empresa');
    expect(elemento.textContent).toContain('Ana Souza');
  });

  it('troca o filtro e pede à API a nova situação', async () => {
    executar.mockResolvedValue(painel);
    const { botao } = await montar();
    executar.mockResolvedValue({ ...painel, areas: [] });
    botao('Ausentes')?.click();
    await Promise.resolve();
    expect(executar).toHaveBeenLastCalledWith({ situacao: 'AUSENTE' });
  });

  it('mostra o vazio com limpar filtros quando nada bate', async () => {
    executar.mockResolvedValue({ ...painel, areas: [] });
    const { elemento } = await montar();
    expect(elemento.textContent).toContain('Ninguém por aqui.');
    expect(elemento.textContent).toContain('Limpar filtros');
  });

  it('mostra erro com tentar de novo', async () => {
    executar.mockRejectedValue({ status: 403, mensagem: 'x' });
    const { elemento } = await montar();
    expect(elemento.querySelector('[role="alert"]')?.textContent).toContain(
      'Você não tem acesso a este módulo. Fale com o administrador.',
    );
    expect(elemento.textContent).toContain('Tentar de novo');
  });

  it('abre uma linha por vez', async () => {
    executar.mockResolvedValue(painel);
    const { elemento, fixture } = await montar();
    const cabecalhos = [
      ...elemento.querySelectorAll<HTMLButtonElement>(
        'prax-linha-pessoa button',
      ),
    ];
    cabecalhos[0].click();
    cabecalhos[1].click();
    fixture.detectChanges();
    expect(cabecalhos[0].getAttribute('aria-expanded')).toBe('false');
    expect(cabecalhos[1].getAttribute('aria-expanded')).toBe('true');
  });

  it('abre a linha da pessoa pedida na URL (vindo do Início) e respeita o filtro', async () => {
    executar.mockResolvedValue(painel);
    const { elemento } = await montar({ pessoa: 'v2', situacao: 'AUSENTE' });
    expect(executar).toHaveBeenCalledWith({ situacao: 'AUSENTE' });
    const abertas = elemento.querySelectorAll(
      'prax-linha-pessoa button[aria-expanded="true"]',
    );
    expect(abertas).toHaveLength(1);
    expect(abertas[0].textContent).toContain('Caio Lima');
  });

  it('ignora situação inventada na URL', async () => {
    executar.mockResolvedValue(painel);
    await montar({ situacao: 'QUALQUER' });
    expect(executar).toHaveBeenCalledWith({ situacao: 'TODOS' });
  });
});
