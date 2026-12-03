import type { Routes } from '@angular/router';
import { Moldura } from './compartilhado/moldura';
import { TelaListaAdmissoes } from './funcionalidades/admissoes/apresentacao/tela-lista-admissoes';
import { TelaNovaAdmissao } from './funcionalidades/admissoes/apresentacao/tela-nova-admissao';
import {
  exigeModulo,
  exigeSessao,
} from './funcionalidades/auth/apresentacao/guardas';
import { TelaLogin } from './funcionalidades/auth/apresentacao/tela-login';

export const routes: Routes = [
  { path: 'login', component: TelaLogin },
  {
    path: '',
    component: Moldura,
    canActivate: [exigeSessao],
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'admissoes' },
      {
        path: 'admissoes',
        canActivate: [exigeModulo('ADMISSAO')],
        children: [
          { path: '', component: TelaListaAdmissoes },
          { path: 'nova', component: TelaNovaAdmissao },
          // Detalhe (:id) entra na Task 6.
        ],
      },
      // Empresas (Task 7).
    ],
  },
  { path: '**', redirectTo: '' },
];
