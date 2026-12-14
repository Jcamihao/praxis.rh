import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { PilulaPrazo } from './pilula-prazo';

function montar(
  nivel: 'perto' | 'vencido' | 'ok',
  texto: string,
  prefixo = '',
) {
  const fixture = TestBed.createComponent(PilulaPrazo);
  fixture.componentRef.setInput('urgencia', { nivel, dias: 1, texto });
  fixture.componentRef.setInput('prefixo', prefixo);
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

describe('PilulaPrazo', () => {
  it.each([
    ['perto', 'Faltam 3 dias', 'tom-amarelo', 'forma-cheio'],
    ['vencido', 'Vencido há 2 dias', 'tom-rosa', 'forma-vazado'],
    ['ok', 'Faltam 20 dias', 'tom-azul', 'forma-cheio'],
  ] as const)(
    '%s: escreve os dias e muda tom e forma',
    (nivel, texto, tom, forma) => {
      const pilula = montar(nivel, texto).querySelector(
        'prax-pilula-dp',
      ) as HTMLElement;
      expect(pilula.textContent?.trim()).toBe(texto);
      expect(pilula.classList).toContain(tom);
      expect(pilula.classList).toContain(forma);
    },
  );

  it('aceita prefixo antes do texto', () => {
    const pilula = montar('ok', 'Faltam 9 dias', 'Prazo: ').querySelector(
      'prax-pilula-dp',
    );
    expect(pilula?.textContent?.trim()).toBe('Prazo: Faltam 9 dias');
  });
});
