import type { Provider } from '@angular/core';
import { ListarAfastamentosUseCase } from './aplicacao/afastamentos.use-cases';
import { ListarAsosUseCase } from './aplicacao/asos.use-cases';
import { ListarCatsUseCase } from './aplicacao/cats.use-cases';
import { RepositorioAfastamentos } from './aplicacao/repositorio-afastamentos';
import { RepositorioAsos } from './aplicacao/repositorio-asos';
import { RepositorioCats } from './aplicacao/repositorio-cats';
import { RepositorioAfastamentosHttp } from './infra/repositorio-afastamentos.http';
import { RepositorioAsosHttp } from './infra/repositorio-asos.http';
import { RepositorioCatsHttp } from './infra/repositorio-cats.http';

/**
 * Provider mínimo da aba "Saúde e afastamentos" na Pessoa (fora de /dp): só as leituras de ASO, afastamento e CAT.
 */
export const PROVEDORES_SAUDE_PESSOA: Provider[] = [
  { provide: RepositorioAsos, useClass: RepositorioAsosHttp },
  { provide: RepositorioAfastamentos, useClass: RepositorioAfastamentosHttp },
  { provide: RepositorioCats, useClass: RepositorioCatsHttp },
  ListarAsosUseCase,
  ListarAfastamentosUseCase,
  ListarCatsUseCase,
];
