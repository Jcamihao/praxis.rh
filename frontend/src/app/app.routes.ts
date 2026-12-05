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
  rotaInicial,
} from './funcionalidades/auth/apresentacao/guardas';
import { TelaSemAcesso } from './funcionalidades/auth/apresentacao/tela-sem-acesso/tela-sem-acesso';
import { TelaInicio } from './funcionalidades/inicio/apresentacao/tela-inicio/tela-inicio';
import { TelaPessoas } from './funcionalidades/pessoas/apresentacao/tela-pessoas/tela-pessoas';
import { TelaLogin } from './funcionalidades/auth/apresentacao/tela-login/tela-login';
import { TelaLembretes } from './funcionalidades/lembretes/apresentacao/tela-lembretes/tela-lembretes';

import { capturarTokenDoLink } from './funcionalidades/candidato/apresentacao/guarda-token';

// Telas novas da etapa 3 carregam sob demanda: o bundle inicial já está perto do orçamento.
const carregarTelaPonto = () =>
  import('./funcionalidades/ponto/apresentacao/tela-ponto/tela-ponto').then(
    (modulo) => modulo.TelaPonto,
  );
const carregarTelaPontoPessoa = () =>
  import('./funcionalidades/ponto/apresentacao/tela-ponto-pessoa/tela-ponto-pessoa').then(
    (modulo) => modulo.TelaPontoPessoa,
  );
const carregarTelaAusencias = () =>
  import('./funcionalidades/ausencias/apresentacao/tela-ausencias/tela-ausencias').then(
    (modulo) => modulo.TelaAusencias,
  );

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
      {
        path: '',
        pathMatch: 'full',
        canActivate: [rotaInicial],
        component: TelaInicio,
      },
      {
        path: 'pessoas',
        canActivate: [exigeModulo('PESSOAS')],
        component: TelaPessoas,
      },
      {
        path: 'admissoes',
        canActivate: [exigeModulo('ADMISSAO')],
        children: [
          { path: '', component: TelaListaAdmissoes },
          { path: 'nova', component: TelaNovaAdmissao },
          { path: ':id', component: TelaDetalheAdmissao },
        ],
      },
      {
        path: 'ponto',
        canActivate: [exigeModulo('PONTO')],
        children: [
          { path: '', loadComponent: carregarTelaPonto },
          { path: ':vinculoId', loadComponent: carregarTelaPontoPessoa },
        ],
      },
      {
        path: 'ausencias',
        canActivate: [exigeModulo('FERIAS')],
        loadComponent: carregarTelaAusencias,
      },
      // Lembretes não depende de módulo: vale para qualquer escritório.
      { path: 'lembretes', component: TelaLembretes },
      { path: 'sem-acesso', component: TelaSemAcesso },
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
