import type { Routes } from '@angular/router';
import { PROVEDORES_FERIAS_COLETIVAS } from './provedores-ferias-coletivas';

const carregarTelaFeriasColetivas = () =>
  import('./apresentacao/tela-ferias-coletivas/tela-ferias-coletivas').then(
    (modulo) => modulo.TelaFeriasColetivas,
  );
const carregarTelaFeriasColetivasDetalhe = () =>
  import('./apresentacao/tela-ferias-coletivas-detalhe/tela-ferias-coletivas-detalhe').then(
    (modulo) => modulo.TelaFeriasColetivasDetalhe,
  );

/**
 * Rotas de Férias coletivas, carregadas sob demanda junto com os repositórios
 * (fora do bundle inicial). Entrada em app.routes.ts com exigeModulo('FERIAS').
 */
export const ROTAS_FERIAS_COLETIVAS: Routes = [
  {
    path: '',
    providers: PROVEDORES_FERIAS_COLETIVAS,
    children: [
      { path: '', loadComponent: carregarTelaFeriasColetivas },
      { path: ':id', loadComponent: carregarTelaFeriasColetivasDetalhe },
    ],
  },
];
