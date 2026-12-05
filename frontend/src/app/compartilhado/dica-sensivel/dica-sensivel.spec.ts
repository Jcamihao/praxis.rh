import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { DicaSensivel } from './dica-sensivel';

describe('DicaSensivel', () => {
  it('mostra o texto padrão do kit com o cadeado', () => {
    const fixture = TestBed.createComponent(DicaSensivel);
    fixture.detectChanges();
    const elemento = fixture.nativeElement as HTMLElement;
    expect(elemento.textContent).toContain(
      'Campo sensível: pode ter dado de saúde. Escreva só o necessário.',
    );
    expect(elemento.querySelector('prax-icone')).not.toBeNull();
  });
});
