import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { LINKS_FORMULARIOS } from '../../../../nucleo/formularios/token-links-formularios';
import { ChamadaFinal } from './chamada-final';

const LINKS = {
  testeGratis: 'https://forms.gle/abc123',
  aviso: 'https://forms.gle/def456',
};

describe('ChamadaFinal', () => {
  it('renderiza os textos principais', () => {
    TestBed.configureTestingModule({
      providers: [{ provide: LINKS_FORMULARIOS, useValue: LINKS }],
    });
    const fixture = TestBed.createComponent(ChamadaFinal);
    fixture.detectChanges();
    const raiz = fixture.nativeElement as HTMLElement;
    const texto = raiz.textContent ?? '';
    expect(texto).toContain(
      'Veja o sistema funcionando com os dados da sua rotina',
    );
    expect(raiz.querySelector('a[data-demo]')?.textContent).toBe(
      'Testar grátis por 14 dias',
    );
    expect(raiz.querySelector('a[data-demo]')?.getAttribute('href')).toBe(
      LINKS.testeGratis,
    );
    expect(raiz.querySelector('a[data-demo]')?.getAttribute('target')).toBe(
      '_blank',
    );
    expect(raiz.querySelector('a[data-demo]')?.getAttribute('rel')).toBe(
      'noopener noreferrer',
    );
  });
});
