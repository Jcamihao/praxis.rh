import { TestBed } from '@angular/core/testing';
import {
  ActivatedRoute,
  convertToParamMap,
  provideRouter,
} from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CarregarPainelPessoasUseCase } from '../../../pessoas/aplicacao/carregar-painel-pessoas.use-case';
import {
  CarregarPontoPessoaUseCase,
  type PainelPontoPessoa,
} from '../../aplicacao/carregar-ponto-pessoa.use-case';
import {
  ApagarAjusteBancoUseCase,
  ApagarFeriadoPontoUseCase,
  CriarAjusteBancoUseCase,
  CriarFeriadoPontoUseCase,
  SalvarJornadaPontoUseCase,
} from '../../aplicacao/configuracao-ponto.use-cases';
import { TelaPontoPessoa } from './tela-ponto-pessoa';

const painel = (): PainelPontoPessoa => ({
  mes: {
    dias: [
      {
        vinculoId: 'v1',
        dia: '2026-12-02',
        entrada: '09:00',
        saidaIntervalo: '12:00',
        retornoIntervalo: '13:00',
        saida: '18:00',
        atrasoMin: 0,
        trabalhadoMin: 480,
        origem: 'MANUAL',
        observacao: null,
        atualizadoEm: '2026-12-02T21:00:00Z',
      },
    ],
    trabalhadoMin: 480,
    saldoMesMin: 0,
    saldoBancoMin: 120,
    pendencias: ['2026-12-03'],
  },
  jornada: {
    entradaPrevista: '09:00',
    jornadaDiariaMin: 480,
    diasUteis: [1, 2, 3, 4, 5],
  },
  ajustes: [
    {
      id: 'a1',
      dia: '2026-12-01',
      minutos: 120,
      motivo: 'Compensação',
      criadoEm: '2026-12-01T10:00:00Z',
    },
  ],
  feriados: [{ id: 'f1', dia: '2026-12-25', nome: 'Natal' }],
});

describe('TelaPontoPessoa', () => {
  const carregar =
    vi.fn<(v: string, mes: string) => Promise<PainelPontoPessoa>>();
  const pessoas = vi.fn<() => Promise<unknown>>();
  const salvarJornada = vi.fn<(v: string, j: unknown) => Promise<unknown>>();
  const criarAjuste = vi.fn<(v: string, a: unknown) => Promise<unknown>>();
  const apagarAjuste = vi.fn<(v: string, id: string) => Promise<void>>();
  const criarFeriado = vi.fn<(f: unknown) => Promise<unknown>>();
  const apagarFeriado = vi.fn<(id: string) => Promise<void>>();

  const montar = async () => {
    const fixture = TestBed.createComponent(TelaPontoPessoa);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const elemento = fixture.nativeElement as HTMLElement;
    return { fixture, elemento };
  };

  beforeEach(() => {
    [
      carregar,
      pessoas,
      salvarJornada,
      criarAjuste,
      apagarAjuste,
      criarFeriado,
      apagarFeriado,
    ].forEach((m) => m.mockReset());
    pessoas.mockResolvedValue({
      contadores: {},
      areas: [
        {
          area: null,
          total: 1,
          naEmpresa: 0,
          itens: [{ vinculoId: 'v1', nome: 'Ana Souza' }],
        },
      ],
    });
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: { paramMap: convertToParamMap({ vinculoId: 'v1' }) },
          },
        },
        {
          provide: CarregarPainelPessoasUseCase,
          useValue: { executar: pessoas },
        },
        {
          provide: CarregarPontoPessoaUseCase,
          useValue: { executar: carregar },
        },
        {
          provide: SalvarJornadaPontoUseCase,
          useValue: { executar: salvarJornada },
        },
        {
          provide: CriarAjusteBancoUseCase,
          useValue: { executar: criarAjuste },
        },
        {
          provide: ApagarAjusteBancoUseCase,
          useValue: { executar: apagarAjuste },
        },
        {
          provide: CriarFeriadoPontoUseCase,
          useValue: { executar: criarFeriado },
        },
        {
          provide: ApagarFeriadoPontoUseCase,
          useValue: { executar: apagarFeriado },
        },
      ],
    });
  });

  afterEach(() => vi.restoreAllMocks());

  it('mostra o nome, as marcações, os dias sem registro e os ajustes', async () => {
    carregar.mockResolvedValue(painel());
    const { elemento } = await montar();
    expect(elemento.textContent).toContain('Ana Souza');
    expect(elemento.textContent).toContain('Sem registro em: 03/12/2026.');
    expect(elemento.textContent).toContain('Compensação');
    expect(elemento.textContent).toContain('Natal');
    expect(elemento.textContent).toContain('+2h');
  });

  it('valida o ajuste antes de chamar a API', async () => {
    carregar.mockResolvedValue(painel());
    const { elemento, fixture } = await montar();
    const lancar = [...elemento.querySelectorAll('button')].find(
      (b) => b.textContent?.trim() === 'Lançar ajuste',
    );
    lancar?.click();
    fixture.detectChanges();
    expect(criarAjuste).not.toHaveBeenCalled();
    expect(elemento.textContent).toContain('Informe o dia.');
  });

  it('lança ajuste válido e recarrega o mês', async () => {
    carregar.mockResolvedValue(painel());
    criarAjuste.mockResolvedValue({});
    const { elemento, fixture } = await montar();
    const dia = elemento.querySelector<HTMLInputElement>('#ajuste-dia');
    const minutos = elemento.querySelector<HTMLInputElement>('#ajuste-minutos');
    const motivo = elemento.querySelector<HTMLInputElement>('#ajuste-motivo');
    if (!dia || !minutos || !motivo) throw new Error('campos ausentes');
    for (const [campo, valor] of [
      [dia, '2026-12-04'],
      [minutos, '-30'],
      [motivo, 'Saída cedo'],
    ] as const) {
      campo.value = valor;
      campo.dispatchEvent(new Event('input'));
    }
    [...elemento.querySelectorAll('button')]
      .find((b) => b.textContent?.trim() === 'Lançar ajuste')
      ?.click();
    await fixture.whenStable();
    expect(criarAjuste).toHaveBeenCalledWith('v1', {
      dia: '2026-12-04',
      minutos: -30,
      motivo: 'Saída cedo',
    });
    expect(carregar).toHaveBeenCalledTimes(2);
  });

  it('mostra erro de tentar de novo quando o mês falha', async () => {
    carregar.mockRejectedValueOnce({ status: 500, mensagem: 'x' });
    const { elemento } = await montar();
    expect(elemento.textContent).toContain(
      'Não deu para carregar o ponto desta pessoa. Tente de novo.',
    );
  });
});
