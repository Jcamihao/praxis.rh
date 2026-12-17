import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { PilulaDp } from './pilula-status';

describe('PilulaDp', () => {
  const montar = (forma: 'cheio' | 'anel', tom: 'amarelo' | 'branco') => {
    const fixture = TestBed.createComponent(PilulaDp);
    fixture.componentRef.setInput('rotulo', 'Fechada');
    fixture.componentRef.setInput('forma', forma);
    fixture.componentRef.setInput('tom', tom);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  };

  it('escreve o rótulo e aplica a forma e o tom como classes', () => {
    const elemento = montar('anel', 'branco');
    expect(elemento.textContent).toContain('Fechada');
    expect(elemento.classList.contains('forma-anel')).toBe(true);
    expect(elemento.classList.contains('tom-branco')).toBe(true);
  });

  it('com ícone no lugar do ponto, não desenha a marca', () => {
    const fixture = TestBed.createComponent(PilulaDp);
    fixture.componentRef.setInput('rotulo', 'Assinado');
    fixture.componentRef.setInput('icone', 'historico');
    fixture.detectChanges();
    const elemento = fixture.nativeElement as HTMLElement;
    expect(elemento.querySelector('prax-icone')).not.toBeNull();
    expect(elemento.querySelector('.marca')).toBeNull();
  });
});
