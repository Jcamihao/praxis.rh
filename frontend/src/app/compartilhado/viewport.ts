import { Injectable, signal } from '@angular/core';

/** Largura de corte do celular, a mesma do kit Mobile e das regras de CSS (720 px). */
export const CONSULTA_CELULAR = '(max-width: 720px)';

/**
 * Diz se a tela é de celular. Serve só onde o protótipo troca a ESTRUTURA do HTML entre desktop e celular
 * (o resto usa media query). Sem matchMedia (testes) vale desktop.
 */
@Injectable({ providedIn: 'root' })
export class Viewport {
  readonly celular = signal(false);

  constructor() {
    if (typeof matchMedia !== 'function') return;
    const consulta = matchMedia(CONSULTA_CELULAR);
    this.celular.set(consulta.matches);
    consulta.addEventListener('change', (evento) =>
      this.celular.set(evento.matches),
    );
  }
}
