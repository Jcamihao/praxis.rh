import type { Routes } from '@angular/router';
import { Moldura } from './compartilhado/moldura';
import { TelaListaAdmissoes } from './funcionalidades/admissoes/apresentacao/tela-lista-admissoes';
import { TelaDetalheAdmissao } from './funcionalidades/admissoes/apresentacao/tela-detalhe-admissao';
import { TelaNovaAdmissao } from './funcionalidades/admissoes/apresentacao/tela-nova-admissao';
import { TelaListaEmpresas } from './funcionalidades/empresas/apresentacao/tela-lista-empresas';
import { TelaModeloEmpresa } from './funcionalidades/empresas/apresentacao/tela-modelo-empresa';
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
          { path: ':id', component: TelaDetalheAdmissao },
        ],
      },
      { path: 'sem-acesso', children: [] },
      {
        path: 'empresas',
        canActivate: [exigeModulo('ADMISSAO')],
        children: [
          { path: '', component: TelaListaEmpresas },
          { path: ':id/modelo', component: TelaModeloEmpresa },
        ],
      },
    ],
  },
  { path: '**', redirectTo: '' },
];
