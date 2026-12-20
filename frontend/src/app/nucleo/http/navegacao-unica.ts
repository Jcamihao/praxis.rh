import { inject, Injectable } from '@angular/core';
import { NavigationExtras, Router } from '@angular/router';

/** Várias chamadas podem falhar juntas com 402: só a primeira navega; a navegação em curso ainda não mudou a URL. */
@Injectable({ providedIn: 'root' })
export class NavegacaoUnica {
  private readonly router = inject(Router);
  private emCurso = false;

  ir(destino: string, extras?: NavigationExtras): void {
    if (this.emCurso || this.router.url.split('?')[0] === destino) return;
    this.emCurso = true;
    const navegacao = extras
      ? this.router.navigate([destino], extras)
      : this.router.navigate([destino]);
    void navegacao.finally(() => {
      this.emCurso = false;
    });
  }
}
