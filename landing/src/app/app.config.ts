import {
  inject,
  provideAppInitializer,
  provideBrowserGlobalErrorListeners,
  provideZoneChangeDetection,
  type ApplicationConfig,
} from '@angular/core';
import { provideClientHydration } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { environment } from '../environments/environment';
import { EM_PRODUCAO } from './nucleo/formularios/modo-producao';
import { validarLinksFormularios } from './nucleo/formularios/links-formularios';
import { LINKS_FORMULARIOS } from './nucleo/formularios/token-links-formularios';
import { routes } from './app.routes';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideZoneChangeDetection({ eventCoalescing: true }),
    provideRouter(routes),
    provideClientHydration(),
    { provide: EM_PRODUCAO, useValue: environment.producao },
    {
      provide: LINKS_FORMULARIOS,
      useFactory: () =>
        validarLinksFormularios(
          environment.linksFormularios,
          inject(EM_PRODUCAO),
        ),
    },
    provideAppInitializer(() => {
      inject(LINKS_FORMULARIOS);
    }),
  ],
};
