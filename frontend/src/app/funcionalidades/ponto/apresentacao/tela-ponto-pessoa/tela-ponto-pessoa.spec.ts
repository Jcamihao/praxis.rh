import { TestBed } from '@angular/core/testing';
import {
  ActivatedRoute,
  convertToParamMap,
  provideRouter,
} from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CarregarPainelPessoasUseCase } from '../../../pessoas/aplicacao/carregar-painel-pessoas.use-case';
import { GravarMarcacaoPontoUseCase } from '../../aplicacao/acoes-ponto.use-cases';
import {
  CarregarPontoPessoaUseCase,
  type PainelPontoPessoa,
} from '../../aplicacao/carregar-ponto-pessoa.use-case';
import {
  ApagarAjusteBancoUseCase,
  ApagarFeriadoPontoUseCase,
  CriarAjusteBancoUseCase,
  CriarFeriadoPontoUseCase,
  ListarFeriadosPontoUseCase,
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
  const gravar =
    vi.fn<(v: string, d: string, b: unknown) => Promise<unknown>>();
  const salvarJornada = vi.fn<(v: string, j: unknown) => Promise<unknown>>();
  const criarAjuste = vi.fn<(v: string, a: unknown) => Promise<unknown>>();
  const apagarAjuste = vi.fn<(v: string, id: string) => Promise<void>>();
  const listarFeriados = vi.fn<(ano: number) => Promise<unknown>>();
  const criarFeriado = vi.fn<(f: unknown) => Promise<unknown>>();
  const apagarFeriado = vi.fn<(id: string) => Promise<void>>();

  const montar = async () => {
    const fixture = TestBed.createComponent(TelaPontoPessoa);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const elemento = fixture.nativeElement as HTMLElement;
    const botao = (nome: string) =>
      [...elemento.querySelectorAll('button')].find(
        (b) => b.textContent?.trim() === nome,
      );
    const aba = async (nome: string) => {
      botao(nome)?.click();
      await fixture.whenStable();
      fixture.detectChanges();
    };
    const digitar = (seletor: string, valor: string) => {
      const campo = elemento.querySelector<
        HTMLInputElement | HTMLTextAreaElement
      >(seletor);
      if (!campo) throw new Error('campo ausente ' + seletor);
      campo.value = valor;
      campo.dispatchEvent(new Event('input'));
    };
    return { fixture, elemento, botao, aba, digitar };
  };

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-10T15:00:00Z'));
    [
      carregar,
      pessoas,
      gravar,
      salvarJornada,
      criarAjuste,
      apagarAjuste,
      listarFeriados,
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
          itens: [{ vinculoId: 'v1', nome: 'Ana Souza', cargo: 'Analista' }],
        },
      ],
    });
    listarFeriados.mockResolvedValue([
      { id: 'f1', dia: '2026-12-25', nome: 'Natal' },
    ]);
    const usar = (token: unknown, executar: unknown) => ({
      provide: token,
      useValue: { executar },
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
        usar(CarregarPainelPessoasUseCase, pessoas),
        usar(CarregarPontoPessoaUseCase, carregar),
        usar(GravarMarcacaoPontoUseCase, gravar),
        usar(SalvarJornadaPontoUseCase, salvarJornada),
        usar(CriarAjusteBancoUseCase, criarAjuste),
        usar(ApagarAjusteBancoUseCase, apagarAjuste),
        usar(ListarFeriadosPontoUseCase, listarFeriados),
        usar(CriarFeriadoPontoUseCase, criarFeriado),
        usar(ApagarFeriadoPontoUseCase, apagarFeriado),
      ],
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('hero com nome, cargo e totais; mês com uma linha por dia e a pendência', async () => {
    carregar.mockResolvedValue(painel());
    const { elemento } = await montar();
    expect(elemento.querySelector('h1')?.textContent).toContain('Ana Souza');
    expect(elemento.querySelector('.subtitulo')?.textContent).toContain(
      'Analista',
    );
    const numeros = elemento.querySelector('.numeros')?.textContent ?? '';
    expect(numeros).toContain('8h');
    expect(numeros).toContain('em dezembro');
    expect(numeros).toContain('+2h');
    expect(numeros).toContain('1 dia sem registro');
    expect(elemento.querySelectorAll('prax-dia-ponto')).toHaveLength(31);
    expect(elemento.textContent).toContain('Feriado · Natal');
    expect(elemento.textContent).toContain('Sem registro');
  });

  it('mostra erro com Tentar de novo quando o mês falha', async () => {
    carregar.mockRejectedValueOnce({ status: 500, mensagem: 'x' });
    const { elemento } = await montar();
    expect(elemento.textContent).toContain(
      'Não deu para carregar o ponto desta pessoa. Tente de novo.',
    );
    expect(elemento.textContent).toContain('Tentar de novo');
  });

  it('Ajustar abre o diálogo, valida e grava as batidas do dia', async () => {
    carregar.mockResolvedValue(painel());
    gravar.mockResolvedValue({});
    const { fixture, elemento, botao, digitar } = await montar();
    elemento.querySelector<HTMLButtonElement>('button.ajustar')?.click();
    fixture.detectChanges();
    expect(elemento.querySelector('[role="dialog"]')?.textContent).toContain(
      'Ajustar 03/12',
    );
    botao('Salvar batidas')?.click();
    fixture.detectChanges();
    expect(gravar).not.toHaveBeenCalled();
    expect(elemento.textContent).toContain('Horário inválido. Use HH:MM.');
    digitar('#batida-entrada', '0900');
    digitar('#batida-saidaIntervalo', '1200');
    digitar('#batida-retorno', '1300');
    digitar('#batida-saida', '1800');
    botao('Salvar batidas')?.click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(gravar).toHaveBeenCalledWith('v1', '2026-12-03', {
      entrada: '09:00',
      saidaIntervalo: '12:00',
      retornoIntervalo: '13:00',
      saida: '18:00',
    });
    expect(carregar).toHaveBeenCalledTimes(2);
    expect(elemento.querySelector('[role="dialog"]')).toBeNull();
    expect(elemento.textContent).toContain('Batidas salvas.');
  });

  it('Banco de horas: mostra saldo e ajustes e valida o novo ajuste antes da API', async () => {
    carregar.mockResolvedValue(painel());
    const { fixture, elemento, botao, aba } = await montar();
    await aba('Banco de horas');
    expect(elemento.textContent).toContain('de crédito no banco');
    expect(elemento.textContent).toContain('Compensação');
    botao('Lançar ajuste')?.click();
    fixture.detectChanges();
    expect(criarAjuste).not.toHaveBeenCalled();
    expect(elemento.textContent).toContain('Data inválida. Use dd/mm/aaaa.');
    expect(elemento.textContent).toContain('Informe horas ou minutos.');
    expect(elemento.textContent).toContain('Escreva o motivo.');
  });

  it('Banco de horas: lança ajuste de compensação e recarrega o mês', async () => {
    carregar.mockResolvedValue(painel());
    criarAjuste.mockResolvedValue({});
    const { fixture, botao, aba, digitar } = await montar();
    await aba('Banco de horas');
    digitar('#ajuste-dia', '04122026');
    botao('Compensar')?.click();
    fixture.detectChanges();
    digitar('input[aria-label="Minutos"]', '30');
    digitar('#ajuste-motivo', 'Saída cedo');
    botao('Lançar ajuste')?.click();
    await fixture.whenStable();
    expect(criarAjuste).toHaveBeenCalledWith('v1', {
      dia: '2026-12-04',
      minutos: -30,
      motivo: 'Saída cedo',
    });
    expect(carregar).toHaveBeenCalledTimes(2);
  });

  it('Banco de horas: apagar ajuste pede confirmação e só apaga no botão Apagar ajuste', async () => {
    carregar.mockResolvedValue(painel());
    apagarAjuste.mockResolvedValue();
    const { fixture, elemento, botao, aba } = await montar();
    await aba('Banco de horas');
    elemento
      .querySelector<HTMLButtonElement>(
        'button[aria-label^="Apagar ajuste de"]',
      )
      ?.click();
    fixture.detectChanges();
    const dialogo = elemento.querySelector('[role="dialog"]');
    expect(dialogo?.textContent).toContain('+2h em 01/12: Compensação.');
    botao('Voltar')?.click();
    fixture.detectChanges();
    expect(apagarAjuste).not.toHaveBeenCalled();
    expect(elemento.querySelector('[role="dialog"]')).toBeNull();
    elemento
      .querySelector<HTMLButtonElement>(
        'button[aria-label^="Apagar ajuste de"]',
      )
      ?.click();
    fixture.detectChanges();
    botao('Apagar ajuste')?.click();
    await fixture.whenStable();
    expect(apagarAjuste).toHaveBeenCalledWith('v1', 'a1');
  });

  it('Jornada: preenche com a jornada da API e salva dias e horas', async () => {
    carregar.mockResolvedValue(painel());
    salvarJornada.mockResolvedValue({});
    const { fixture, elemento, botao, aba } = await montar();
    await aba('Jornada');
    expect(
      elemento.querySelector<HTMLInputElement>('#jornada-entrada')?.value,
    ).toBe('09:00');
    expect(elemento.textContent).toContain('5 dias · 40 h por semana');
    botao('sáb')?.click();
    fixture.detectChanges();
    expect(elemento.textContent).toContain('6 dias · 48 h por semana');
    elemento
      .querySelector<HTMLButtonElement>(
        'button[aria-label="Diminuir uma hora"]',
      )
      ?.click();
    fixture.detectChanges();
    botao('Salvar jornada')?.click();
    await fixture.whenStable();
    expect(salvarJornada).toHaveBeenCalledWith('v1', {
      entradaPrevista: '09:00',
      jornadaDiariaMin: 420,
      diasUteis: [1, 2, 3, 4, 5, 6],
    });
  });

  it('Feriados: lista, recusa data repetida e adiciona um novo', async () => {
    carregar.mockResolvedValue(painel());
    criarFeriado.mockResolvedValue({});
    const { fixture, elemento, botao, aba, digitar } = await montar();
    await aba('Feriados');
    expect(listarFeriados).toHaveBeenCalledWith(2026);
    expect(elemento.textContent).toContain('Natal');
    digitar('#feriado-dia', '25122026');
    digitar('#feriado-nome', 'Outro');
    botao('Adicionar feriado')?.click();
    fixture.detectChanges();
    expect(criarFeriado).not.toHaveBeenCalled();
    expect(elemento.textContent).toContain('Já existe feriado nesta data.');
    digitar('#feriado-dia', '24122026');
    digitar('#feriado-nome', 'Véspera');
    botao('Adicionar feriado')?.click();
    await fixture.whenStable();
    expect(criarFeriado).toHaveBeenCalledWith({
      dia: '2026-12-24',
      nome: 'Véspera',
    });
  });

  it('Feriados: remover mostra o toast com Desfazer', async () => {
    carregar.mockResolvedValue(painel());
    apagarFeriado.mockResolvedValue();
    const { fixture, elemento, aba } = await montar();
    await aba('Feriados');
    elemento
      .querySelector<HTMLButtonElement>(
        'button[aria-label="Remover feriado Natal"]',
      )
      ?.click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(apagarFeriado).toHaveBeenCalledWith('f1');
    expect(elemento.querySelector('prax-toast')?.textContent).toContain(
      'Feriado removido.',
    );
    expect(elemento.querySelector('prax-toast')?.textContent).toContain(
      'Desfazer',
    );
  });

  it('Feriados: Desfazer cadastra o mesmo feriado de volta', async () => {
    carregar.mockResolvedValue(painel());
    apagarFeriado.mockResolvedValue();
    criarFeriado.mockResolvedValue({});
    const { fixture, elemento, aba } = await montar();
    await aba('Feriados');
    elemento
      .querySelector<HTMLButtonElement>(
        'button[aria-label="Remover feriado Natal"]',
      )
      ?.click();
    await fixture.whenStable();
    fixture.detectChanges();
    const desfazer = [
      ...(elemento.querySelector('prax-toast')?.querySelectorAll('button') ??
        []),
    ].find((b) => b.textContent?.includes('Desfazer'));
    desfazer?.click();
    await fixture.whenStable();
    expect(criarFeriado).toHaveBeenCalledWith({
      dia: '2026-12-25',
      nome: 'Natal',
    });
  });
});
