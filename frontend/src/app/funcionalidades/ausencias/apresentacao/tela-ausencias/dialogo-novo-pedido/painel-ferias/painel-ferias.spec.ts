import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { PainelFerias } from './painel-ferias';

describe('PainelFerias', () => {
  it('mostra saldo, o que sobra e marca a regra que falhou', () => {
    const fixture = TestBed.createComponent(PainelFerias);
    fixture.componentRef.setInput('analise', {
      saldo: 18,
      depois: 'Depois deste pedido: 6 dias.',
      erro: '',
      regras: [
        { ok: true, titulo: 'Até 30 dias', detalhe: 'Este pedido: 12 dias.' },
        { ok: false, titulo: 'Dentro do saldo', detalhe: 'Saldo: 18 dias.' },
      ],
    });
    fixture.detectChanges();
    const elemento = fixture.nativeElement as HTMLElement;
    expect(elemento.textContent).toContain('18 dias');
    expect(elemento.textContent).toContain('Depois deste pedido: 6 dias.');
    expect(elemento.querySelectorAll('.marca.falha')).toHaveLength(1);
  });

  it('mostra o esqueleto enquanto carrega', () => {
    const fixture = TestBed.createComponent(PainelFerias);
    fixture.componentRef.setInput('carregando', true);
    fixture.detectChanges();
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('[aria-busy]'),
    ).not.toBeNull();
  });
});
