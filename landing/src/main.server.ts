import {
  bootstrapApplication,
  type BootstrapContext,
} from '@angular/platform-browser';
import { App } from './app/app';
import { configServidorFinal } from './app/app.config.server';

export default function bootstrap(contexto: BootstrapContext) {
  return bootstrapApplication(App, configServidorFinal, contexto);
}
