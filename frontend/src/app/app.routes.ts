import type { Routes } from '@angular/router';
import { Moldura } from './compartilhado/moldura';
import { exigeSessao } from './funcionalidades/auth/apresentacao/guardas';
import { TelaLogin } from './funcionalidades/auth/apresentacao/tela-login';

export const routes: Routes = [
  { path: 'login', component: TelaLogin },
  {
    path: '',
    component: Moldura,
    canActivate: [exigeSessao],
    children: [
      // Rotas internas do painel (admissões, empresas) entram nas Tasks 5 e 6.
    ],
  },
  { path: '**', redirectTo: '' },
];
