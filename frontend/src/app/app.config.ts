import {
  provideBrowserGlobalErrorListeners,
  provideZoneChangeDetection,
  type ApplicationConfig,
} from '@angular/core';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { provideRouter } from '@angular/router';
import { routes } from './app.routes';
import { interceptorCsrf } from './nucleo/http/interceptor-csrf';
import { interceptorErro } from './nucleo/http/interceptor-erro';
import { interceptoSessao } from './nucleo/http/interceptor-sessao';
import { RepositorioSessao } from './funcionalidades/auth/aplicacao/repositorio-sessao';
import { RepositorioSessaoHttp } from './funcionalidades/auth/infra/repositorio-sessao.http';

// A ordem importa: erro é o mais externo (normaliza por último), sessão vê o
// 401 cru antes da normalização e o CSRF roda em cada tentativa (inclusive a
// repetida após renovar).
export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideZoneChangeDetection({ eventCoalescing: true }),
    provideRouter(routes),
    provideHttpClient(
      withInterceptors([interceptorErro, interceptoSessao, interceptorCsrf]),
    ),
    { provide: RepositorioSessao, useClass: RepositorioSessaoHttp },
  ],
};
