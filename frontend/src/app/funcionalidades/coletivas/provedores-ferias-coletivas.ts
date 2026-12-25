import type { Provider } from '@angular/core';
import {
  AplicarFeriasColetivasUseCase,
  CancelarFeriasColetivasUseCase,
  CriarFeriasColetivasUseCase,
  ListarFeriasColetivasUseCase,
  ObterFeriasColetivasUseCase,
  RegistrarAvisoColetivaUseCase,
} from './aplicacao/ferias-coletivas.use-cases';
import { RepositorioFeriasColetivas } from './aplicacao/repositorio-ferias-coletivas';
import { RepositorioFeriasColetivasHttp } from './infra/repositorio-ferias-coletivas.http';

/**
 * Providers do grupo de rotas /ferias-coletivas (composição, no padrão
 * provedores-dp): fica fora de app.config para o bundle inicial não carregar
 * a feature, que está perto do orçamento.
 */
export const PROVEDORES_FERIAS_COLETIVAS: Provider[] = [
  {
    provide: RepositorioFeriasColetivas,
    useClass: RepositorioFeriasColetivasHttp,
  },
  ListarFeriasColetivasUseCase,
  ObterFeriasColetivasUseCase,
  CriarFeriasColetivasUseCase,
  RegistrarAvisoColetivaUseCase,
  AplicarFeriasColetivasUseCase,
  CancelarFeriasColetivasUseCase,
];
