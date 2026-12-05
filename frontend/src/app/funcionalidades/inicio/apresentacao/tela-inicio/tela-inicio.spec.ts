import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CarregarInicioUseCase } from '../../aplicacao/carregar-inicio.use-case';
import type { Inicio } from '../../dominio/inicio';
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

  it('mostra erro com tentar de novo quando a carga falha', async () => {
    executar.mockRejectedValue({ status: 429, retryAfterSegundos: 30 });
    const elemento = await montar();
    expect(elemento.querySelector('[role="alert"]')?.textContent).toContain(
      'Tente de novo em 30 segundos.',
    );
    expect(elemento.textContent).toContain('Tentar de novo');
  });
});
