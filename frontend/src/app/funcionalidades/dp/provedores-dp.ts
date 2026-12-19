import type { Provider } from '@angular/core';
import * as afastamentos from './aplicacao/afastamentos.use-cases';
import * as asos from './aplicacao/asos.use-cases';
import * as ativosSemAso from './aplicacao/ativos-sem-aso.use-cases';
import * as calendario from './aplicacao/calendario.use-cases';
import * as cats from './aplicacao/cats.use-cases';
import * as checklists from './aplicacao/checklists.use-cases';
import * as conferencia from './aplicacao/conferencia.use-cases';
import * as desligamentos from './aplicacao/desligamentos.use-cases';
import * as pendencias from './aplicacao/pendencias-dp.use-cases';
import * as periodicidade from './aplicacao/periodicidade.use-cases';
import * as pgr from './aplicacao/pgr.use-cases';
import { RepositorioAfastamentos } from './aplicacao/repositorio-afastamentos';
import { RepositorioAsos } from './aplicacao/repositorio-asos';
import { RepositorioCalendario } from './aplicacao/repositorio-calendario';
import { RepositorioCats } from './aplicacao/repositorio-cats';
import { RepositorioConferencia } from './aplicacao/repositorio-conferencia';
import { RepositorioDesligamentos } from './aplicacao/repositorio-desligamentos';
import { RepositorioChecklists } from './aplicacao/repositorio-checklists';
import { RepositorioPendenciasDp } from './aplicacao/repositorio-pendencias-dp';
import { RepositorioPeriodicidade } from './aplicacao/repositorio-periodicidade';
import { RepositorioPgr } from './aplicacao/repositorio-pgr';
import { RepositorioSaudeDp } from './aplicacao/repositorio-saude-dp';
import { RepositorioAfastamentosHttp } from './infra/repositorio-afastamentos.http';
import { RepositorioAsosHttp } from './infra/repositorio-asos.http';
import { RepositorioCalendarioHttp } from './infra/repositorio-calendario.http';
import { RepositorioCatsHttp } from './infra/repositorio-cats.http';
import { RepositorioConferenciaHttp } from './infra/repositorio-conferencia.http';
import { RepositorioDesligamentosHttp } from './infra/repositorio-desligamentos.http';
import { RepositorioChecklistsHttp } from './infra/repositorio-checklists.http';
import { RepositorioPendenciasDpHttp } from './infra/repositorio-pendencias-dp.http';
import { RepositorioPeriodicidadeHttp } from './infra/repositorio-periodicidade.http';
import { RepositorioPgrHttp } from './infra/repositorio-pgr.http';
import { RepositorioSaudeDpHttp } from './infra/repositorio-saude-dp.http';

type Classe = new (...argumentos: never[]) => unknown;

/** Toda classe exportada pelos arquivos de casos de uso é um caso de uso (nenhum exporta tipo em tempo de execução). */
function casosDeUso(...modulos: Record<string, unknown>[]): Provider[] {
  return modulos.flatMap((modulo) => Object.values(modulo) as Classe[]);
}

/**
 * Providers do grupo de rotas /dp (composição, fica fora de app.config para o bundle inicial não carregar o DP).
 * Os casos de uso entram aqui também: são providedIn 'root' e, sem isso, não enxergariam os repositórios deste grupo.
 */
export const PROVEDORES_DP: Provider[] = [
  { provide: RepositorioAfastamentos, useClass: RepositorioAfastamentosHttp },
  { provide: RepositorioAsos, useClass: RepositorioAsosHttp },
  { provide: RepositorioCalendario, useClass: RepositorioCalendarioHttp },
  { provide: RepositorioCats, useClass: RepositorioCatsHttp },
  { provide: RepositorioConferencia, useClass: RepositorioConferenciaHttp },
  { provide: RepositorioPgr, useClass: RepositorioPgrHttp },
  { provide: RepositorioDesligamentos, useClass: RepositorioDesligamentosHttp },
  { provide: RepositorioChecklists, useClass: RepositorioChecklistsHttp },
  { provide: RepositorioPeriodicidade, useClass: RepositorioPeriodicidadeHttp },
  { provide: RepositorioSaudeDp, useClass: RepositorioSaudeDpHttp },
  { provide: RepositorioPendenciasDp, useClass: RepositorioPendenciasDpHttp },
  ...casosDeUso(
    afastamentos,
    asos,
    ativosSemAso,
    calendario,
    cats,
    checklists,
    conferencia,
    desligamentos,
    pendencias,
    periodicidade,
    pgr,
  ),
];
