import { inject } from '@angular/core';
import type { CanActivateFn } from '@angular/router';
import { Router } from '@angular/router';
import { ObterPerfilUseCase } from '../aplicacao/obter-perfil.use-case';
import { SessaoStore } from '../aplicacao/sessao.store';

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

export const exigeAdmin: CanActivateFn = () => inject(SessaoStore).ehAdmin();

export const exigeModulo =
  (nome: string): CanActivateFn =>
  () =>
    inject(SessaoStore).temModulo(nome);
