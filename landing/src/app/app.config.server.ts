import { mergeApplicationConfig, type ApplicationConfig } from '@angular/core';
import { provideServerRendering, withRoutes } from '@angular/ssr';
import { appConfig } from './app.config';
import { rotasServidor } from './app.routes.server';

const configServidor: ApplicationConfig = {
  providers: [provideServerRendering(withRoutes(rotasServidor))],
};

export const configServidorFinal = mergeApplicationConfig(
  appConfig,
  configServidor,
);
