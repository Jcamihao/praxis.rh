import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Rodape } from './rodape';

describe('Rodape', () => {
  afterEach(() => vi.useRealTimers());

  it('calcula o ano em tempo de execução', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2031-06-15T12:00:00'));
    const fixture = TestBed.createComponent(Rodape);
    fixture.detectChanges();
    const ano = (fixture.nativeElement as HTMLElement).querySelector(
      '[data-year]',
    );
    expect(ano?.textContent).toBe('2031');
  });

  it('renderiza os textos principais', () => {
    const fixture = TestBed.createComponent(Rodape);
    fixture.detectChanges();
    const raiz = fixture.nativeElement as HTMLElement;
    const texto = raiz.textContent ?? '';
    expect(texto).toContain('tech.praxis.hq@gmail.com');
    expect(texto).toContain('© ' + new Date().getFullYear() + ' Praxis');
    expect(raiz.querySelectorAll('li').length).toBe(3);
  });
});
