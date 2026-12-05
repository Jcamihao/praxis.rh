import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { AvisoErro } from './aviso-erro';

describe('AvisoErro', () => {
  const montar = (texto: string) => {
    const fixture = TestBed.createComponent(AvisoErro);
    fixture.componentRef.setInput('texto', texto);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  };

  it('mostra a mensagem com ícone e anuncia como alerta', () => {
    const elemento = montar('Use até 120 caracteres no nome.');
    expect(elemento.getAttribute('role')).toBe('alert');
    expect(elemento.querySelector('prax-icone')).not.toBeNull();
    expect(elemento.textContent).toContain('Use até 120 caracteres no nome.');
  });
});
