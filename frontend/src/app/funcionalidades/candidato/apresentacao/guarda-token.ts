import { inject } from '@angular/core';
import { RedirectCommand, Router, type CanActivateFn } from '@angular/router';
import { TokenDoLink } from '../aplicacao/token-do-link';

/**
 * Tira o token da rota antes de qualquer tela: guarda na memória e redireciona
 * para /admissao substituindo a entrada do histórico, assim o token não fica na
 * rota do Router nem na barra.
 */
export const capturarTokenDoLink: CanActivateFn = (rota) => {
  const token = rota.paramMap.get('token');
  if (token) inject(TokenDoLink).definir(token);
  return new RedirectCommand(inject(Router).createUrlTree(['/admissao']), {
    replaceUrl: true,
  });
};
