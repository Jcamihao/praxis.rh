import { inject } from '@angular/core';
import {
  RedirectCommand,
  Router,
  type ActivatedRouteSnapshot,
  type CanActivateFn,
} from '@angular/router';
import { TokenDoLink } from '../aplicacao/token-do-link';

/**
 * Tira o token da rota antes de qualquer tela: guarda na memória e redireciona
 * para o destino substituindo a entrada do histórico, assim o token não fica na
 * rota do Router nem na barra.
 */
export const capturarTokenEm =
  (destino: string): CanActivateFn =>
  (rota: ActivatedRouteSnapshot) => {
    const token = rota.paramMap.get('token');
    if (token) inject(TokenDoLink).definir(token);
    return new RedirectCommand(inject(Router).createUrlTree([destino]), {
      replaceUrl: true,
    });
  };

export const capturarTokenDoLink = capturarTokenEm('/admissao');
