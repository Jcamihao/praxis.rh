import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { PalcoTela } from './palco-tela';

const TELA = {
  slug: 'inicio',
  altDesktop: 'Alt desktop',
  altCelular: 'Alt celular',
};

@Component({
  imports: [PalcoTela],
  template: '<div prax-palco-tela [tela]="tela" [tardio]="tardio"></div>',
})
class Hospedeiro {
  tela = TELA;
  tardio = false;
}

function renderizar(tardio: boolean): HTMLElement {
  const fixture = TestBed.createComponent(Hospedeiro);
  fixture.componentInstance.tardio = tardio;
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

describe('PalcoTela', () => {
  it('renderiza imagens de desktop e celular com srcset', () => {
    const raiz = renderizar(false);
    const [desktop, celular] = Array.from(raiz.querySelectorAll('img'));
    expect(raiz.querySelector('.stage')).not.toBeNull();
    expect(desktop.getAttribute('srcset')).toBe(
      'assets/img/inicio-desk-960.webp 960w, assets/img/inicio-desk-1600.webp 1600w',
    );
    expect(celular.getAttribute('srcset')).toBe(
      'assets/img/inicio-cel-390.webp 390w, assets/img/inicio-cel-780.webp 780w',
    );
    expect(desktop.alt).toBe('Alt desktop');
    expect(celular.alt).toBe('Alt celular');
  });

  it('prioriza o celular quando não é tardio', () => {
    const [desktop, celular] = Array.from(
      renderizar(false).querySelectorAll('img'),
    );
    expect(celular.getAttribute('fetchpriority')).toBe('high');
    expect(desktop.hasAttribute('loading')).toBe(false);
  });

  it('carrega de forma tardia quando pedido', () => {
    const imagens = Array.from(renderizar(true).querySelectorAll('img'));
    for (const imagem of imagens) {
      expect(imagem.getAttribute('loading')).toBe('lazy');
      expect(imagem.getAttribute('decoding')).toBe('async');
      expect(imagem.hasAttribute('fetchpriority')).toBe(false);
    }
  });
});
