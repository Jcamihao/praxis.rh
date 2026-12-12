import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { LINKS_FORMULARIOS } from '../../../../nucleo/formularios/token-links-formularios';
import { PaginaLanding } from './pagina-landing';

describe('PaginaLanding', () => {
  it('compõe navbar, seções e rodapé na ordem da referência', () => {
    TestBed.configureTestingModule({
      providers: [
        {
          provide: LINKS_FORMULARIOS,
          useValue: {
            demonstracao: 'https://forms.gle/abc123',
            aviso: 'https://forms.gle/def456',
          },
        },
      ],
    });
    const fixture = TestBed.createComponent(PaginaLanding);
    fixture.detectChanges();
    const raiz = fixture.nativeElement as HTMLElement;
    const ids = Array.from(raiz.querySelectorAll('main > section')).map(
      (secao) => secao.id,
    );
    expect(ids).toEqual([
      '',
      'problema',
      'modulos',
      'como-funciona',
      'em-breve',
      'seguranca',
      'perguntas',
      '',
    ]);
    expect(raiz.querySelector('a.skip')?.getAttribute('href')).toBe(
      '#conteudo',
    );
    expect(raiz.querySelector('header#topo-nav')).not.toBeNull();
    expect(raiz.querySelector('main#conteudo')?.getAttribute('tabindex')).toBe(
      '-1',
    );
    expect(raiz.querySelector('footer.footer')).not.toBeNull();
  });
});
