import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { casos, configurarTela, detalheExemplo } from './apoio-testes';
import { TelaPessoaDetalhe } from './tela-pessoa-detalhe';

describe('TelaPessoaDetalhe: contadores de documentos no topo', () => {
  beforeEach(configurarTela);
  afterEach(() => vi.restoreAllMocks());

  async function montar(contagem?: { vencidos: number; aVencer30: number }) {
    casos.obter.mockResolvedValue(
      detalheExemplo(contagem ? { documentosVencimento: contagem } : {}),
    );
    const fixture = TestBed.createComponent(TelaPessoaDetalhe);
    const el = fixture.nativeElement as HTMLElement;
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(el.querySelector('h1')?.textContent).toContain('Ana Souza');
    });
    return el;
  }

  it('mostra a contagem e a pílula do pior caso (vencido ganha)', async () => {
    const el = await montar({ vencidos: 1, aVencer30: 2 });
    expect(el.querySelector('.contadores')?.textContent).toContain(
      '1 vencido · 2 vencem em até 30 dias',
    );
    expect(
      el.querySelector('.contadores prax-pilula-dp')?.textContent,
    ).toContain('Vencido');
  });

  it('só a vencer: pílula de 30 dias', async () => {
    const el = await montar({ vencidos: 0, aVencer30: 1 });
    expect(el.querySelector('.contadores')?.textContent).toContain(
      '0 vencidos · 1 vence em até 30 dias',
    );
    expect(
      el.querySelector('.contadores prax-pilula-dp')?.textContent,
    ).toContain('Vence em até 30 dias');
  });

  it('sem documento vencendo: a linha aparece sem pílula', async () => {
    const el = await montar({ vencidos: 0, aVencer30: 0 });
    expect(el.querySelector('.contadores')).not.toBeNull();
    expect(el.querySelector('.contadores prax-pilula-dp')).toBeNull();
  });

  it('resposta sem contagem (campo ausente): não mostra a linha', async () => {
    const el = await montar();
    expect(el.querySelector('.contadores')).toBeNull();
  });
});
