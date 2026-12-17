import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { LinhaObrigacao } from './linha-obrigacao';

@Component({
  selector: 'prax-teste-linha-obrigacao',
  imports: [LinhaObrigacao],
  template: `
    <prax-linha-obrigacao
      rotulo="Recolhimento do FGTS"
      vencimento="2026-12-18"
      dataOriginal="2026-12-20"
    >
      <span class="selo-teste">Regra em validação</span>
    </prax-linha-obrigacao>
  `,
})
class HospedeLinhaObrigacao {}

describe('LinhaObrigacao', () => {
  const montar = (vencimento: string, dataOriginal: string | null) => {
    const fixture = TestBed.createComponent(LinhaObrigacao);
    fixture.componentRef.setInput('rotulo', 'Entrega da DCTFWeb');
    fixture.componentRef.setInput('vencimento', vencimento);
    fixture.componentRef.setInput('dataOriginal', dataOriginal);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  };

  it('sem dataOriginal mostra o vencimento e não mostra a nota', () => {
    const elemento = montar('2026-12-15', null);
    expect(elemento.textContent).toContain('Entrega da DCTFWeb');
    expect(elemento.textContent).toContain('Vence em 15/12');
    expect(elemento.textContent).toContain('15/12/2026');
    expect(elemento.textContent).not.toContain('antecipado');
    expect(elemento.querySelector('.era')).toBeNull();
  });

  it('com dataOriginal mostra a nota de antecipação e o era dd/mm', () => {
    const elemento = montar('2026-12-18', '2026-12-20');
    expect(elemento.textContent).toContain(
      'Vence em 18/12 · antecipado: dia não útil',
    );
    expect(elemento.querySelector('.era')?.textContent).toContain('era 20/12');
  });

  it('projeta o selo pelo ng-content', () => {
    const fixture = TestBed.createComponent(HospedeLinhaObrigacao);
    fixture.detectChanges();
    const elemento = fixture.nativeElement as HTMLElement;
    expect(elemento.querySelector('.selo .selo-teste')?.textContent).toContain(
      'Regra em validação',
    );
  });
});
