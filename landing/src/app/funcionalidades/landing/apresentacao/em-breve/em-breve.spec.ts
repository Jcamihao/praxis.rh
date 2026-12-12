import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { LINKS_FORMULARIOS } from '../../../../nucleo/formularios/token-links-formularios';
import { EmBreve } from './em-breve';

const LINKS = {
  demonstracao: 'https://forms.gle/abc123',
  aviso: 'https://forms.gle/def456',
};

function montar(): HTMLElement {
  TestBed.configureTestingModule({
    providers: [{ provide: LINKS_FORMULARIOS, useValue: LINKS }],
  });
  const fixture = TestBed.createComponent(EmBreve);
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

describe('EmBreve', () => {
  it('renderiza os textos principais e os módulos', () => {
    const raiz = montar();
    expect(raiz.textContent).toContain('Folha e DP');
    expect(raiz.querySelectorAll('.chips li').length).toBe(2);
    expect(raiz.querySelector('form')).toBeNull();
  });

  it('botão abre o Google Forms de aviso em nova aba', () => {
    const botao = montar().querySelector<HTMLAnchorElement>('.notify a')!;
    expect(botao.textContent).toBe('Quero ser avisado');
    expect(botao.getAttribute('href')).toBe(LINKS.aviso);
    expect(botao.getAttribute('target')).toBe('_blank');
    expect(botao.getAttribute('rel')).toBe('noopener noreferrer');
  });
});
