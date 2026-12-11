import type { Routes } from '@angular/router';

export const routes: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./funcionalidades/landing/apresentacao/pagina-landing/pagina-landing').then(
        (modulo) => modulo.PaginaLanding,
      ),
  },
  {
    path: 'contratar',
    loadComponent: () =>
      import('./funcionalidades/contratar/apresentacao/pagina-contratar/pagina-contratar').then(
        (modulo) => modulo.PaginaContratar,
      ),
  },
];
