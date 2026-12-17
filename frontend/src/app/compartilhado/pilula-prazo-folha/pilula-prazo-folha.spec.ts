import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { PilulaPrazoFolha } from './pilula-prazo-folha';

describe('PilulaPrazoFolha', () => {
  const montar = (variante: 'atrasada' | 'sem-competencia', texto?: string) => {
    const fixture = TestBed.createComponent(PilulaPrazoFolha);
    fixture.componentRef.setInput('variante', variante);
    if (texto !== undefined) fixture.componentRef.setInput('texto', texto);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  };

  it('atrasada mostra o texto livre com o relógio', () => {
    const elemento = montar('atrasada', 'Atrasada · prazo era 07/12');
    expect(elemento.textContent).toContain('Atrasada · prazo era 07/12');
    expect(elemento.querySelector('prax-icone')).not.toBeNull();
    expect(elemento.querySelector('prax-pilula-dp')).toBeNull();
  });

  it('atrasada sem texto informado usa a palavra Atrasada', () => {
    expect(montar('atrasada').textContent).toContain('Atrasada');
  });

  it('sem competência usa a pílula de contorno com anel', () => {
    const elemento = montar('sem-competencia');
    expect(elemento.textContent).toContain('Sem competência');
    const pilula = elemento.querySelector('prax-pilula-dp');
    expect(pilula?.classList.contains('forma-anel')).toBe(true);
    expect(elemento.querySelector('.atrasada')).toBeNull();
  });
});
