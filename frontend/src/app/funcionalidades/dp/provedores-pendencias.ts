import type { Provider } from '@angular/core';
import {
  AceitarPendenciaDpUseCase,
  DispensarPendenciaDpUseCase,
  ListarPendenciasDpUseCase,
} from './aplicacao/pendencias-dp.use-cases';
import { RepositorioPendenciasDp } from './aplicacao/repositorio-pendencias-dp';
import { RepositorioPendenciasDpHttp } from './infra/repositorio-pendencias-dp.http';

/**
 * Provider mínimo das pendências sugeridas. A tela de Lembretes (fora de /dp) usa direto no componente,
 * sem puxar o grupo DP inteiro. Os casos de uso entram aqui porque o injetor da raiz não enxerga o repositório.
 */
export const PROVEDORES_PENDENCIAS_DP: Provider[] = [
  { provide: RepositorioPendenciasDp, useClass: RepositorioPendenciasDpHttp },
  ListarPendenciasDpUseCase,
  AceitarPendenciaDpUseCase,
  DispensarPendenciaDpUseCase,
];
