import { inject } from '@angular/core';
import type { CanActivateFn, UrlTree } from '@angular/router';
import { Router } from '@angular/router';
import { ObterPerfilUseCase } from '../aplicacao/obter-perfil.use-case';
import { SessaoStore } from '../aplicacao/sessao.store';
import { PARAMETRO_AVISO, VALOR_AVISO_ACESSO } from './aviso-acesso';

export const exigeSessao: CanActivateFn = async () => {
  const router = inject(Router);
  const sessao = inject(SessaoStore);
  if (sessao.autenticado()) return true;
  try {
    await inject(ObterPerfilUseCase).executar();
    return true;
  } catch {
    return router.createUrlTree(['/login']);
  }
};

/** Sem módulo a rota vai para /sem-acesso: /admissoes exige o mesmo módulo e faria laço. */
export const exigeModulo =
  (nome: string): CanActivateFn =>
  (): boolean | UrlTree => {
    const sessao = inject(SessaoStore);
    const router = inject(Router);
    if (!sessao.autenticado()) return router.createUrlTree(['/login']);
    if (sessao.temModulo(nome)) return true;
    return router.createUrlTree(['/sem-acesso'], {
      queryParams: { [PARAMETRO_AVISO]: VALOR_AVISO_ACESSO },
    });
  };

export const exigeAdmin: CanActivateFn = (): boolean | UrlTree => {
  const sessao = inject(SessaoStore);
  const router = inject(Router);
  if (!sessao.autenticado()) return router.createUrlTree(['/login']);
  if (sessao.ehAdmin()) return true;
  return router.createUrlTree(['/admissoes'], {
    queryParams: { [PARAMETRO_AVISO]: VALOR_AVISO_ACESSO },
  });
};
