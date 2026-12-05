import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CarregarInicioUseCase } from '../../aplicacao/carregar-inicio.use-case';
import type { Inicio } from '../../dominio/inicio';
import { DecidirPedidoUseCase } from '../../../ausencias/aplicacao/decidir-pedido.use-case';
import { LembrarPendenciaPontoUseCase } from '../../../ponto/aplicacao/acoes-ponto.use-cases';
import { TelaInicio } from './tela-inicio';

const inicioVazio: Inicio = {
  data: '2026-12-05',
  naEmpresa: { presentes: 2, total: 4 },
  atrasos: 1,
  ausentes: 0,
  pedidos: 1,
  chegadas: [
    {
      vinculoId: 'v1',
      nome: 'Ana Souza',
      iniciais: 'AS',
      entrada: '08:02',
      atrasado: true,
    },
  ],
  pedidosPendentes: [],
  pendenciasPonto: [],
  lembretes: { atrasados: 0, hoje: 1, proximos7Dias: 2 },
};

describe('TelaInicio', () => {
  const executar = vi.fn<() => Promise<Inicio>>();

  const montar = async () => {
    const fixture = TestBed.createComponent(TelaInicio);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  };

  beforeEach(() => {
    executar.mockReset();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: DecidirPedidoUseCase, useValue: { executar: vi.fn() } },
        {
          provide: LembrarPendenciaPontoUseCase,
          useValue: { executar: vi.fn() },
        },
        { provide: CarregarInicioUseCase, useValue: { executar } },
      ],
    });
  });

  afterEach(() => vi.restoreAllMocks());

  it('mostra as frases e a chegada atrasada com texto, não só cor', async () => {
    executar.mockResolvedValue(inicioVazio);
    const elemento = await montar();
    expect(elemento.textContent).toContain('2 de 4 na empresa.');
    expect(elemento.textContent).toContain('1 atraso.');
    expect(elemento.textContent).toContain('Atrasado');
    expect(elemento.textContent).toContain('Ana Souza');
  });

  it('esconde a frase de módulo desligado (nulo) em vez de mostrar zero', async () => {
    executar.mockResolvedValue({
      ...inicioVazio,
      naEmpresa: null,
      ausentes: null,
    });
    const elemento = await montar();
    expect(elemento.textContent).not.toContain('na empresa.');
    expect(elemento.textContent).not.toContain('ausente');
  });

  it('monta a linha do tempo com link para a pessoa e marca o atraso com texto', async () => {
    executar.mockResolvedValue(inicioVazio);
    const elemento = await montar();
    const link = elemento.querySelector<HTMLAnchorElement>('.linha .entrada a');
    expect(link?.getAttribute('href')).toBe('/pessoas?pessoa=v1');
    expect(link?.getAttribute('title')).toBe('Ana Souza, 08:02');
    expect(elemento.querySelectorAll('.linha .marca')).toHaveLength(4);
    expect(elemento.querySelector('.linha .etiqueta')?.textContent).toContain(
      'Atrasado',
    );
  });

  it('mostra pedidos com período curto e tipo legível, e pendências com avatar', async () => {
    executar.mockResolvedValue({
      ...inicioVazio,
      chegadas: [],
      pedidosPendentes: [
        {
          id: 'a1',
          vinculoId: 'v2',
          nome: 'Camila Duarte',
          tipo: 'FERIAS',
          inicio: '2027-01-05',
          fim: '2027-01-16',
          dias: 12,
          motivo: 'Viagem em família',
        },
      ],
      pendenciasPonto: [
        {
          vinculoId: 'v3',
          nome: 'Isabela Rocha',
          dia: '2026-12-04',
          descricao: 'Sem registro',
        },
      ],
    });
    const elemento = await montar();
    expect(elemento.querySelector('.periodo')?.textContent).toBe(
      '05/01 – 16/01',
    );
    expect(elemento.textContent).toContain('Férias · 12 dias');
    expect(elemento.textContent).toContain('Sem registro em 04/12.');
    expect(elemento.querySelector('.cartoes prax-avatar')).not.toBeNull();
    expect(elemento.textContent).toContain('Ninguém registrou entrada hoje.');
  });

  it('mostra os vazios das seções sem pedidos nem pendências', async () => {
    executar.mockResolvedValue({ ...inicioVazio, chegadas: [] });
    const elemento = await montar();
    expect(elemento.textContent).toContain('Nenhum pedido pendente.');
    expect(elemento.textContent).toContain('Nenhum registro faltando.');
  });

  it('mostra o carregando antes da resposta', () => {
    executar.mockReturnValue(new Promise(() => undefined));
    const fixture = TestBed.createComponent(TelaInicio);
    fixture.detectChanges();
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('.esqueleto'),
    ).not.toBeNull();
  });

  it('mostra erro com tentar de novo quando a carga falha', async () => {
    executar.mockRejectedValue({ status: 429, retryAfterSegundos: 30 });
    const elemento = await montar();
    expect(elemento.querySelector('[role="alert"]')?.textContent).toContain(
      'Tente de novo em 30 segundos.',
    );
    expect(elemento.textContent).toContain('Tentar de novo');
  });
});
