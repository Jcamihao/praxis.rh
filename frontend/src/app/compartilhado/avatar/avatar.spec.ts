import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { Avatar } from './avatar';

describe('Avatar', () => {
  const montar = (nome: string) => {
    const fixture = TestBed.createComponent(Avatar);
    fixture.componentRef.setInput('nome', nome);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  };

  it('mostra as iniciais e usa uma das cinco cores pastel', () => {
    const elemento = montar('Camila Duarte');
    expect(elemento.textContent?.trim()).toBe('CD');
    expect(elemento.className).toMatch(/cor-[1-5]/);
  });

  it('a mesma pessoa tem sempre a mesma cor', () => {
    expect(montar('Bruno Carvalho').className).toBe(
      montar('Bruno Carvalho').className,
    );
  });
});
