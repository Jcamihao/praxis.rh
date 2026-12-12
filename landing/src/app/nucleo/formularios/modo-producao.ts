import { InjectionToken } from '@angular/core';

/* Padrão seguro: sem configuração explícita, vale o comportamento de produção. */
export const EM_PRODUCAO = new InjectionToken<boolean>('EM_PRODUCAO', {
  providedIn: 'root',
  factory: () => true,
});
