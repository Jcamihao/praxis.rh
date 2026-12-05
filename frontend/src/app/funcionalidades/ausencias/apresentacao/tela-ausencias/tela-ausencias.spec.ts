import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CarregarAusenciasUseCase,
  type PainelAusencias,
} from '../../aplicacao/carregar-ausencias.use-case';
import { CriarPedidoAusenciaUseCase } from '../../aplicacao/criar-pedido-ausencia.use-case';
import { DecidirPedidoUseCase } from '../../aplicacao/decidir-pedido.use-case';
import { hojeSaoPaulo, inicioJanela, somarDias } from '../../dominio/ausencias';
import { TelaAusencias } from './tela-ausencias';

const de = inicioJanela(hojeSaoPaulo(new Date()));

const painel = (): PainelAusencias => ({
  resumo: { pedidos: 1, emFeriasAgora: 2, comAtestadoAgora: 1 },
  pedidos: [
    {
      id: 'p1',
      vinculoId: 'v1',
      tipo: 'FERIAS',
      inicio: '2026-12-20',
      fim: '2026-12-29',
      dias: 10,
      situacao: 'PEDIDA',
      origem: 'PEDIDO',
      observacao: null,
      criadoEm: '2026-12-01T10:00:00Z',
      decididoEm: null,
      motivoRecusa: null,
    },
  ],
  calendario: [
    {
      id: 'c1',
      vinculoId: 'v2',
      tipo: 'ATESTADO',
      inicio: somarDias(de, 2),
      fim: somarDias(de, 3),
      situacao: 'REGISTRADA',
    },
  ],
  saldos: [{ vinculoId: 'v1', saldoDias: 18 }],
  nomes: new Map([
    ['v1', 'Ana Souza'],
    ['v2', 'Caio Lima'],
  ]),
});

describe('TelaAusencias', () => {
  const executar =
    vi.fn<(de: string, ate: string) => Promise<PainelAusencias>>();
  const decidir = vi.fn<(id: string, acao: string) => Promise<unknown>>();
  const criar = vi.fn<(pedido: unknown) => Promise<unknown>>();

  const montar = async () => {
    const fixture = TestBed.createComponent(TelaAusencias);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const elemento = fixture.nativeElement as HTMLElement;
    const botao = (nome: string) =>
      [...elemento.querySelectorAll('button')].find(
        (b) =>
          b.getAttribute('aria-label') === nome ||
          (b.textContent ?? '').trim() === nome,
      );
    return { fixture, elemento, botao };
  };

  beforeEach(() => {
    executar.mockReset();
    decidir.mockReset();
    criar.mockReset();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: CarregarAusenciasUseCase, useValue: { executar } },
        { provide: DecidirPedidoUseCase, useValue: { executar: decidir } },
        { provide: CriarPedidoAusenciaUseCase, useValue: { executar: criar } },
      ],
    });
  });

  afterEach(() => vi.restoreAllMocks());

  it('mostra o esqueleto enquanto carrega', async () => {
    executar.mockReturnValue(new Promise(() => {}));
    const { elemento } = await montar();
    expect(elemento.querySelector('[aria-busy="true"]')).not.toBeNull();
  });

  it('carrega a janela de 49 dias e mostra pedidos, calendário e saldos', async () => {
    executar.mockResolvedValue(painel());
    const { elemento } = await montar();
    expect(executar).toHaveBeenCalledWith(de, somarDias(de, 48));
    expect(elemento.textContent).toContain('Ana Souza');
    expect(elemento.textContent).toContain('Caio Lima');
    expect(
      elemento.querySelector('.cartao .numero-grande')?.textContent,
    ).toContain('18');
  });

  it('mostra o estado vazio dos pedidos', async () => {
    executar.mockResolvedValue({
      ...painel(),
      pedidos: [],
      calendario: [],
      saldos: [],
    });
    const { elemento } = await montar();
    expect(elemento.textContent).toContain('Nenhum pedido esperando decisão.');
    expect(elemento.textContent).toContain('Nenhuma ausência neste período.');
    expect(elemento.textContent).toContain('Ninguém com saldo de férias.');
  });

  it('mostra erro com tentar de novo e recarrega ao clicar', async () => {
    executar.mockRejectedValueOnce({ status: 500, mensagem: 'x' });
    const { botao, fixture } = await montar();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'Não foi possível carregar as ausências.',
    );
    executar.mockResolvedValue(painel());
    botao('Tentar de novo')?.click();
    await fixture.whenStable();
    expect(executar).toHaveBeenCalledTimes(2);
  });

  it('aceitar envia a decisão e mostra o pedido como aceito, com desfazer', async () => {
    executar.mockResolvedValue(painel());
    decidir.mockResolvedValue({});
    const { botao, fixture, elemento } = await montar();
    botao('Aceitar pedido de Ana Souza')?.click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(decidir).toHaveBeenCalledWith('p1', 'aprovar');
    expect(elemento.textContent).toContain('• Aceito');
    expect(botao('Desfazer decisão do pedido de Ana Souza')).toBeDefined();
  });

  it('desfazer chama a API com desfazer-decisao', async () => {
    executar.mockResolvedValue(painel());
    decidir.mockResolvedValue({});
    const { botao, fixture } = await montar();
    botao('Recusar pedido de Ana Souza')?.click();
    await fixture.whenStable();
    fixture.detectChanges();
    botao('Desfazer decisão do pedido de Ana Souza')?.click();
    await fixture.whenStable();
    expect(decidir).toHaveBeenLastCalledWith('p1', 'desfazer-decisao');
  });

  it('o diálogo Novo pedido valida antes de enviar', async () => {
    executar.mockResolvedValue(painel());
    const { botao, fixture, elemento } = await montar();
    botao('+ Novo pedido')?.click();
    fixture.detectChanges();
    const enviar = [...elemento.querySelectorAll('button')].find(
      (b) => b.textContent?.trim() === 'Enviar pedido',
    );
    enviar?.click();
    fixture.detectChanges();
    expect(elemento.textContent).toContain('Escolha uma pessoa.');
    expect(criar).not.toHaveBeenCalled();
  });
});
