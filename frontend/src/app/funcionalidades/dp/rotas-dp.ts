import type { Routes } from '@angular/router';
import { PROVEDORES_DP } from './provedores-dp';

const carregarTelaDpPainel = () =>
  import('./apresentacao/tela-dp-painel/tela-dp-painel').then(
    (modulo) => modulo.TelaDpPainel,
  );
const carregarTelaDpAfastamentos = () =>
  import('./apresentacao/tela-dp-afastamentos/tela-dp-afastamentos').then(
    (modulo) => modulo.TelaDpAfastamentos,
  );
const carregarTelaDpAfastamento = () =>
  import('./apresentacao/tela-dp-afastamento/tela-dp-afastamento').then(
    (modulo) => modulo.TelaDpAfastamento,
  );

const carregarTelaDpAsos = () =>
  import('./apresentacao/tela-dp-asos/tela-dp-asos').then(
    (modulo) => modulo.TelaDpAsos,
  );
const carregarTelaDpAso = () =>
  import('./apresentacao/tela-dp-aso/tela-dp-aso').then(
    (modulo) => modulo.TelaDpAso,
  );

/**
 * Rotas do DP (carregadas sob demanda junto com os repositórios, fora do bundle inicial).
 * Próximas telas: cat, pgr, pgr/:id, checklists, periodicidade.
 */
export const ROTAS_DP: Routes = [
  {
    path: '',
    providers: PROVEDORES_DP,
    children: [
      { path: '', loadComponent: carregarTelaDpPainel },
      { path: 'afastamentos', loadComponent: carregarTelaDpAfastamentos },
      { path: 'afastamentos/:id', loadComponent: carregarTelaDpAfastamento },
      { path: 'aso', loadComponent: carregarTelaDpAsos },
      { path: 'aso/:id', loadComponent: carregarTelaDpAso },
    ],
  },
];
