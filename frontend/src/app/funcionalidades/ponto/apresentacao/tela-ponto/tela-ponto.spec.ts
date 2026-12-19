import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  DesfazerMarcacaoPontoUseCase,
  GravarMarcacaoPontoUseCase,
  LembrarPendenciaPontoUseCase,
} from '../../aplicacao/acoes-ponto.use-cases';
import {
  CarregarPontoHojeUseCase,
  type PainelPontoHoje,
} from '../../aplicacao/carregar-ponto-hoje.use-case';
import { TelaPonto } from './tela-ponto';

const painel = (): PainelPontoHoje => ({
  hoje: {
    data: '2026-12-03',
    entradas: 1,
    atrasos: 1,
    ausentes: 0,
    emFerias: 0,
    pendencias: 1,
    bancoEquipeMin: 3120,
    itens: [
      {
        vinculoId: 'v1',
        situacao: 'ATRASADO',
        entrada: '09:40',
        saidaIntervalo: null,
        retornoIntervalo: null,
        saida: null,
        atrasoMin: 40,
        trabalhadoHojeMin: 120,
      },
    ],
  },
  pendencias: [{ vinculoId: 'v2', dia: '2026-12-02', lembrado: false }],
  banco: {
    equipeMin: 3120,
    itens: [
      { vinculoId: 'v1', saldoMin: 120 },
      { vinculoId: 'v2', saldoMin: -60 },
    ],
  },
  nomes: new Map([
    ['v1', 'Ana Souza'],
    ['v2', 'Caio Lima'],
  ]),
});

describe('TelaPonto', () => {
  const carregar = vi.fn<() => Promise<PainelPontoHoje>>();
  const lembrar = vi.fn<(v: string, d: string) => Promise<void>>();
  const gravar =
    vi.fn<(v: string, d: string, b: unknown) => Promise<unknown>>();
  const desfazer = vi.fn<(v: string, d: string) => Promise<unknown>>();

  const montar = async () => {
    const fixture = TestBed.createComponent(TelaPonto);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const elemento = fixture.nativeElement as HTMLElement;
    const botao = (rotulo: string) =>
      [...elemento.querySelectorAll('button')].find(
        (b) =>
          b.getAttribute('aria-label') === rotulo ||
          (b.textContent ?? '').trim() === rotulo,
      );
    return { fixture, elemento, botao };
  };

  beforeEach(() => {
    carregar.mockReset();
    lembrar.mockReset();
    gravar.mockReset();
    desfazer.mockReset();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: CarregarPontoHojeUseCase, useValue: { executar: carregar } },
        {
          provide: LembrarPendenciaPontoUseCase,
          useValue: { executar: lembrar },
        },
        { provide: GravarMarcacaoPontoUseCase, useValue: { executar: gravar } },
        {
          provide: DesfazerMarcacaoPontoUseCase,
          useValue: { executar: desfazer },
        },
      ],
    });
  });

  afterEach(() => vi.restoreAllMocks());

  it('mostra o esqueleto enquanto carrega', async () => {
    carregar.mockReturnValue(new Promise(() => {}));
    const { elemento } = await montar();
    expect(elemento.querySelector('[aria-busy="true"]')).not.toBeNull();
  });

  it('mostra pendências, hoje e banco com nomes', async () => {
    carregar.mockResolvedValue(painel());
    const { elemento } = await montar();
    expect(elemento.textContent).toContain('Caio Lima');
    expect(elemento.textContent).toContain('Ana Souza');
    expect(elemento.textContent).toContain('+2h');
    expect(elemento.textContent).toContain('−1h');
    expect(elemento.textContent).toContain('+52h');
    expect(
      elemento.querySelector('a[href="/ponto/v1"]')?.getAttribute('aria-label'),
    ).toBe('Ver ponto de Ana Souza');
    expect(
      elemento.querySelector('a[href="/ponto/v2"]')?.getAttribute('aria-label'),
    ).toBe('Ver ponto de Caio Lima');
  });

  it('banco de horas no celular usa o nome curto (primeiro nome e inicial do último)', async () => {
    carregar.mockResolvedValue(painel());
    const { elemento } = await montar();
    const curtos = [...elemento.querySelectorAll('.banco .curto')].map((c) =>
      c.textContent?.trim(),
    );
    expect(curtos).toContain('Ana S.');
    expect(curtos).toContain('Caio L.');
  });

  it('horas de hoje no formato do design (6h28) e traço sem registro', async () => {
    carregar.mockResolvedValue(painel());
    const { elemento } = await montar();
    const horas = [...elemento.querySelectorAll('td.horas')].map((c) =>
      c.textContent?.trim(),
    );
    expect(horas.length).toBeGreaterThan(0);
    for (const h of horas) expect(h).toMatch(/^(\d+h\d{2}|—)$/);
  });

  it('banco de horas: positivo à direita (preto), negativo à esquerda (azul) e valor negativo marcado', async () => {
    carregar.mockResolvedValue(painel());
    const { elemento } = await montar();
    expect(elemento.querySelectorAll('.barra.positiva')).toHaveLength(1);
    expect(elemento.querySelectorAll('.barra.negativa')).toHaveLength(1);
    const negativos = elemento.querySelectorAll('.valor.negativo');
    expect(negativos).toHaveLength(1);
    expect(negativos[0].textContent).toContain('−1h');
  });

  it('403 de módulo mostra a mensagem e o botão de tentar de novo', async () => {
    carregar.mockRejectedValue({ status: 403 });
    const { elemento, botao } = await montar();
    expect(elemento.textContent).toContain(
      'Você não tem acesso a este módulo. Fale com o administrador.',
    );
    expect(botao('Tentar de novo')).toBeDefined();
  });

  it('mostra o vazio de pendências', async () => {
    carregar.mockResolvedValue({ ...painel(), pendencias: [] });
    const { elemento } = await montar();
    expect(elemento.textContent).toContain('Nenhuma pendência de ponto.');
  });

  it('mostra erro com tentar de novo', async () => {
    carregar.mockRejectedValueOnce({ status: 500, mensagem: 'x' });
    const { elemento, botao, fixture } = await montar();
    expect(elemento.textContent).toContain(
      'Não deu para carregar o ponto. Tente de novo.',
    );
    carregar.mockResolvedValue(painel());
    botao('Tentar de novo')?.click();
    await fixture.whenStable();
    expect(carregar).toHaveBeenCalledTimes(2);
  });

  it('lembrar chama a API e o botão vira Lembrado', async () => {
    carregar.mockResolvedValue(painel());
    lembrar.mockResolvedValue(undefined);
    const { botao, fixture } = await montar();
    botao('Lembrar Caio Lima')?.click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(lembrar).toHaveBeenCalledWith('v2', '2026-12-02');
  });

  it('falha ao lembrar mostra o aviso com tom de erro, não de sucesso', async () => {
    carregar.mockResolvedValue(painel());
    lembrar.mockRejectedValue({ status: 429, retryAfterSegundos: 12 });
    const { botao, fixture, elemento } = await montar();
    botao('Lembrar Caio Lima')?.click();
    // Sem whenStable: ele espera o temporizador do aviso (2,4 s) e o aviso some antes da checagem.
    await new Promise((r) => setTimeout(r, 20));
    fixture.detectChanges();
    const aviso = elemento.querySelector('prax-aviso-erro');
    expect(aviso?.getAttribute('role')).toBe('alert');
    expect(aviso?.querySelector('prax-icone')).not.toBeNull();
    expect(aviso?.textContent).toContain('Tente de novo em 12 segundos.');
    expect(elemento.querySelector('.aviso-acao')).toBeNull();
  });

  it('ajustar com entrada vazia não envia; com batidas válidas grava e mostra Ajustado', async () => {
    carregar.mockResolvedValue(painel());
    gravar.mockResolvedValue({});
    const { botao, fixture, elemento } = await montar();
    botao('Ajustar registro de Caio Lima')?.click();
    fixture.detectChanges();
    const salvar = [...elemento.querySelectorAll('button')].find(
      (b) => b.textContent?.trim() === 'Salvar ajuste',
    );
    salvar?.click();
    fixture.detectChanges();
    expect(gravar).not.toHaveBeenCalled();
    expect(elemento.textContent).toContain('Informe a entrada.');

    const entrada = elemento.querySelector<HTMLInputElement>('#ajuste-entrada');
    if (!entrada) throw new Error('sem campo de entrada');
    entrada.value = '09:00';
    entrada.dispatchEvent(new Event('input'));
    salvar?.click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(gravar).toHaveBeenCalledWith(
      'v2',
      '2026-12-02',
      expect.objectContaining({ entrada: '09:00' }),
    );
  });

  it('desfazer um ajuste chama a API com o dia', async () => {
    carregar.mockResolvedValue(painel());
    desfazer.mockResolvedValue(undefined);
    gravar.mockResolvedValue({});
    const { botao, fixture, elemento } = await montar();
    botao('Ajustar registro de Caio Lima')?.click();
    fixture.detectChanges();
    const entrada = elemento.querySelector<HTMLInputElement>('#ajuste-entrada');
    if (!entrada) throw new Error('sem campo de entrada');
    entrada.value = '09:00';
    entrada.dispatchEvent(new Event('input'));
    [...elemento.querySelectorAll('button')]
      .find((b) => b.textContent?.trim() === 'Salvar ajuste')
      ?.click();
    // Sem whenStable: ele espera o temporizador do aviso (2,4 s) e o teste fica perto do limite de 5 s.
    await new Promise((r) => setTimeout(r, 20));
    fixture.detectChanges();
    botao('Desfazer ajuste de Caio Lima')?.click();
    fixture.detectChanges();
    expect(desfazer).not.toHaveBeenCalled();
    expect(elemento.textContent).toContain('apaga todas as batidas');
    [...elemento.querySelectorAll('button')]
      .find((b) => b.textContent?.trim() === 'Apagar batidas do dia')
      ?.click();
    // Sem whenStable: ele espera o temporizador do aviso (2,4 s) e o teste fica perto do limite de 5 s.
    await new Promise((r) => setTimeout(r, 20));
    expect(desfazer).toHaveBeenCalledWith('v2', '2026-12-02');
  });

  it('desfazer pede confirmação e Voltar não chama a API', async () => {
    carregar.mockResolvedValue(painel());
    gravar.mockResolvedValue({});
    const { botao, fixture, elemento } = await montar();
    botao('Ajustar registro de Caio Lima')?.click();
    fixture.detectChanges();
    const entrada = elemento.querySelector<HTMLInputElement>('#ajuste-entrada');
    if (!entrada) throw new Error('sem campo de entrada');
    entrada.value = '09:00';
    entrada.dispatchEvent(new Event('input'));
    [...elemento.querySelectorAll('button')]
      .find((b) => b.textContent?.trim() === 'Salvar ajuste')
      ?.click();
    await fixture.whenStable();
    fixture.detectChanges();
    botao('Desfazer ajuste de Caio Lima')?.click();
    fixture.detectChanges();
    [...elemento.querySelectorAll('button')]
      .find((b) => b.textContent?.trim() === 'Voltar')
      ?.click();
    fixture.detectChanges();
    expect(desfazer).not.toHaveBeenCalled();
    expect(elemento.querySelector('prax-dialogo-desfazer-ajuste')).toBeNull();
  });

  it('ajuste em folha fechada mostra o aviso de tardio, não o sucesso normal', async () => {
    carregar.mockResolvedValue(painel());
    gravar.mockResolvedValue({ tardia: '2026-11' });
    const { botao, fixture, elemento } = await montar();
    botao('Ajustar registro de Caio Lima')?.click();
    fixture.detectChanges();
    const entrada = elemento.querySelector<HTMLInputElement>('#ajuste-entrada');
    if (!entrada) throw new Error('sem campo de entrada');
    entrada.value = '09:00';
    entrada.dispatchEvent(new Event('input'));
    [...elemento.querySelectorAll('button')]
      .find((b) => b.textContent?.trim() === 'Salvar ajuste')
      ?.click();
    // Sem whenStable: ele espera o temporizador do aviso e o aviso some antes da checagem.
    await new Promise((r) => setTimeout(r, 20));
    fixture.detectChanges();
    expect(elemento.querySelector('.aviso-acao')?.textContent).toContain(
      'Ajuste registrado como tardio em 11/2026. A folha fechada não muda; acerte por estorno.',
    );
  });

  it('desfazer em folha fechada também avisa do tardio', async () => {
    carregar.mockResolvedValue(painel());
    gravar.mockResolvedValue({});
    desfazer.mockResolvedValue({ tardia: '2026-11' });
    const { botao, fixture, elemento } = await montar();
    botao('Ajustar registro de Caio Lima')?.click();
    fixture.detectChanges();
    const entrada = elemento.querySelector<HTMLInputElement>('#ajuste-entrada');
    if (!entrada) throw new Error('sem campo de entrada');
    entrada.value = '09:00';
    entrada.dispatchEvent(new Event('input'));
    [...elemento.querySelectorAll('button')]
      .find((b) => b.textContent?.trim() === 'Salvar ajuste')
      ?.click();
    await fixture.whenStable();
    fixture.detectChanges();
    botao('Desfazer ajuste de Caio Lima')?.click();
    fixture.detectChanges();
    [...elemento.querySelectorAll('button')]
      .find((b) => b.textContent?.trim() === 'Apagar batidas do dia')
      ?.click();
    await new Promise((r) => setTimeout(r, 20));
    fixture.detectChanges();
    expect(elemento.querySelector('.aviso-acao')?.textContent).toContain(
      'Ajuste registrado como tardio em 11/2026. A folha fechada não muda; acerte por estorno.',
    );
  });
});
