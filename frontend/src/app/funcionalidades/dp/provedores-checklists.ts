import type { Provider } from '@angular/core';
import {
  ListarChecklistsUseCase,
  MarcarPassoChecklistUseCase,
} from './aplicacao/checklists.use-cases';
import { RepositorioChecklists } from './aplicacao/repositorio-checklists';
import { RepositorioChecklistsHttp } from './infra/repositorio-checklists.http';

/**
 * Provider mínimo dos checklists. O grupo de rotas /dp usa dentro de PROVEDORES_DP; o cartão no Detalhe da
 * admissão (fora de /dp) usa direto no componente, sem puxar o grupo DP inteiro.
 */
export const PROVEDORES_CHECKLISTS: Provider[] = [
  { provide: RepositorioChecklists, useClass: RepositorioChecklistsHttp },
  ListarChecklistsUseCase,
  MarcarPassoChecklistUseCase,
];
