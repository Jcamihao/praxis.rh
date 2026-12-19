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
const carregarTelaDpCat = () =>
  import('./apresentacao/tela-dp-cat/tela-dp-cat').then(
    (modulo) => modulo.TelaDpCat,
  );

const carregarTelaDpPgr = () =>
  import('./apresentacao/tela-dp-pgr/tela-dp-pgr').then(
    (modulo) => modulo.TelaDpPgr,
  );
const carregarTelaDpPgrDetalhe = () =>
  import('./apresentacao/tela-dp-pgr-detalhe/tela-dp-pgr-detalhe').then(
    (modulo) => modulo.TelaDpPgrDetalhe,
  );

const carregarTelaDpCalendario = () =>
  import('./apresentacao/tela-dp-calendario/tela-dp-calendario').then(
    (modulo) => modulo.TelaDpCalendario,
  );
const carregarTelaDpConferencia = () =>
  import('./apresentacao/tela-dp-conferencia/tela-dp-conferencia').then(
    (modulo) => modulo.TelaDpConferencia,
  );
const carregarTelaDpDesligamentos = () =>
  import('./apresentacao/tela-dp-desligamentos/tela-dp-desligamentos').then(
    (modulo) => modulo.TelaDpDesligamentos,
  );
const carregarTelaDpDesligamento = () =>
  import('./apresentacao/tela-dp-desligamento/tela-dp-desligamento').then(
    (modulo) => modulo.TelaDpDesligamento,
  );
const carregarTelaDpChecklists = () =>
  import('./apresentacao/tela-dp-checklists/tela-dp-checklists').then(
    (modulo) => modulo.TelaDpChecklists,
  );
const carregarTelaDpPeriodicidade = () =>
  import('./apresentacao/tela-dp-periodicidade/tela-dp-periodicidade').then(
    (modulo) => modulo.TelaDpPeriodicidade,
  );

/**
 * Rotas do DP (carregadas sob demanda junto com os repositórios, fora do bundle inicial).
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
      { path: 'cat', loadComponent: carregarTelaDpCat },
      { path: 'pgr', loadComponent: carregarTelaDpPgr },
      { path: 'pgr/:id', loadComponent: carregarTelaDpPgrDetalhe },
      { path: 'checklists', loadComponent: carregarTelaDpChecklists },
      { path: 'periodicidade', loadComponent: carregarTelaDpPeriodicidade },
      { path: 'calendario', loadComponent: carregarTelaDpCalendario },
      { path: 'conferencia', loadComponent: carregarTelaDpConferencia },
      { path: 'desligamentos', loadComponent: carregarTelaDpDesligamentos },
      {
        path: 'desligamentos/:vinculoId',
        loadComponent: carregarTelaDpDesligamento,
      },
    ],
  },
];
