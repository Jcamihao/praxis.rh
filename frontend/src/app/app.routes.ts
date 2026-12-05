import type { Routes } from '@angular/router';
import { Moldura } from './compartilhado/moldura/moldura';
import { TelaListaAdmissoes } from './funcionalidades/admissoes/apresentacao/tela-lista-admissoes/tela-lista-admissoes';
import { TelaDetalheAdmissao } from './funcionalidades/admissoes/apresentacao/tela-detalhe-admissao/tela-detalhe-admissao';
import { TelaNovaAdmissao } from './funcionalidades/admissoes/apresentacao/tela-nova-admissao/tela-nova-admissao';
import { TelaListaEmpresas } from './funcionalidades/empresas/apresentacao/tela-lista-empresas/tela-lista-empresas';
import { TelaModeloEmpresa } from './funcionalidades/empresas/apresentacao/tela-modelo-empresa/tela-modelo-empresa';
import {
  exigeModulo,
  exigeSessao,
} from './funcionalidades/auth/apresentacao/guardas';
import { TelaLogin } from './funcionalidades/auth/apresentacao/tela-login/tela-login';

import { capturarTokenDoLink } from './funcionalidades/candidato/apresentacao/guarda-token';

const carregarTelaCandidato = () =>
  import('./funcionalidades/candidato/apresentacao/tela-candidato/tela-candidato').then(
    (modulo) => modulo.TelaCandidato,
  );

export const routes: Routes = [
  { path: 'login', component: TelaLogin },
  // Fora da moldura e sem sessão: o candidato não tem login.
  {
    path: 'admissao/:token',
    canActivate: [capturarTokenDoLink],
    loadComponent: carregarTelaCandidato,
  },
  { path: 'admissao', loadComponent: carregarTelaCandidato },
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
