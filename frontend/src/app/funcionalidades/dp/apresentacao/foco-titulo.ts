import { afterNextRender, ElementRef, inject } from '@angular/core';

/** Ao entrar na tela o foco vai para o título (h1), para o leitor de tela anunciar onde a pessoa está. */
export function focarTituloAoEntrar(): void {
  const host = inject<ElementRef<HTMLElement>>(ElementRef);
  afterNextRender(() => {
    const titulo = host.nativeElement.querySelector('h1');
    if (!titulo) return;
    titulo.setAttribute('tabindex', '-1');
    titulo.focus();
  });
}
