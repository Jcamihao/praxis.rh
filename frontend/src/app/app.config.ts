import {
  provideBrowserGlobalErrorListeners,
  provideZoneChangeDetection,
  type ApplicationConfig,
} from '@angular/core';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { provideRouter } from '@angular/router';
import { routes } from './app.routes';
import { interceptorApi } from './nucleo/http/interceptor-api';
import { interceptorCsrf } from './nucleo/http/interceptor-csrf';
import { interceptorErro } from './nucleo/http/interceptor-erro';
import { interceptoSessao } from './nucleo/http/interceptor-sessao';
import { RepositorioAdmissoes } from './funcionalidades/admissoes/aplicacao/repositorio-admissoes';
import { RepositorioPessoas } from './funcionalidades/admissoes/aplicacao/repositorio-pessoas';
import { RepositorioAdmissoesHttp } from './funcionalidades/admissoes/infra/repositorio-admissoes.http';
import { RepositorioPessoasHttp } from './funcionalidades/admissoes/infra/repositorio-pessoas.http';
import { RepositorioEmpresas } from './funcionalidades/empresas/aplicacao/repositorio-empresas';
import { RepositorioEmpresasHttp } from './funcionalidades/empresas/infra/repositorio-empresas.http';
import { RepositorioCandidato } from './funcionalidades/candidato/aplicacao/repositorio-candidato';
import { RepositorioCandidatoHttp } from './funcionalidades/candidato/infra/repositorio-candidato.http';
import { RepositorioSessao } from './funcionalidades/auth/aplicacao/repositorio-sessao';
import { RepositorioSessaoHttp } from './funcionalidades/auth/infra/repositorio-sessao.http';
import { RepositorioInicio } from './funcionalidades/inicio/aplicacao/repositorio-inicio';
import { RepositorioInicioHttp } from './funcionalidades/inicio/infra/repositorio-inicio.http';
import { RepositorioPainelPessoas } from './funcionalidades/pessoas/aplicacao/repositorio-painel-pessoas';
import { RepositorioPainelPessoasHttp } from './funcionalidades/pessoas/infra/repositorio-painel-pessoas.http';
import { RepositorioAusencias } from './funcionalidades/ausencias/aplicacao/repositorio-ausencias';
import { RepositorioAusenciasHttp } from './funcionalidades/ausencias/infra/repositorio-ausencias.http';
import { RepositorioPonto } from './funcionalidades/ponto/aplicacao/repositorio-ponto';
import { RepositorioPontoHttp } from './funcionalidades/ponto/infra/repositorio-ponto.http';
import { RepositorioCadastroPessoas } from './funcionalidades/pessoas/aplicacao/repositorio-cadastro-pessoas';
import { RepositorioCadastroPessoasHttp } from './funcionalidades/pessoas/infra/repositorio-cadastro-pessoas.http';
import { RepositorioFolha } from './funcionalidades/folha/aplicacao/repositorio-folha';
import { RepositorioFolhaHttp } from './funcionalidades/folha/infra/repositorio-folha.http';
import { RepositorioMestreFolha } from './funcionalidades/folha/aplicacao/repositorio-mestre-folha';
import { RepositorioMestreFolhaHttp } from './funcionalidades/folha/infra/repositorio-mestre-folha.http';
import { RepositorioConvencoesFolha } from './funcionalidades/folha/aplicacao/repositorio-convencoes-folha';
import { RepositorioConvencoesFolhaHttp } from './funcionalidades/folha/infra/repositorio-convencoes-folha.http';
import { RepositorioDecimoFolha } from './funcionalidades/folha/aplicacao/repositorio-decimo-folha';
import { RepositorioDecimoFolhaHttp } from './funcionalidades/folha/infra/repositorio-decimo-folha.http';
import { RepositorioRescisaoFolha } from './funcionalidades/folha/aplicacao/repositorio-rescisao-folha';
import { RepositorioRescisaoFolhaHttp } from './funcionalidades/folha/infra/repositorio-rescisao-folha.http';
import { RepositorioCustosFolha } from './funcionalidades/folha/aplicacao/repositorio-custos-folha';
import { RepositorioCustosFolhaHttp } from './funcionalidades/folha/infra/repositorio-custos-folha.http';
import { RepositorioExportacaoFolha } from './funcionalidades/folha/aplicacao/repositorio-exportacao-folha';
import { RepositorioExportacaoFolhaHttp } from './funcionalidades/folha/infra/repositorio-exportacao-folha.http';
import { RepositorioLembretes } from './funcionalidades/lembretes/aplicacao/repositorio-lembretes';
import { RepositorioLembretesHttp } from './funcionalidades/lembretes/infra/repositorio-lembretes.http';
import { RepositorioAfastamentos } from './funcionalidades/dp/aplicacao/repositorio-afastamentos';
import { RepositorioAfastamentosHttp } from './funcionalidades/dp/infra/repositorio-afastamentos.http';
import { RepositorioAsos } from './funcionalidades/dp/aplicacao/repositorio-asos';
import { RepositorioAsosHttp } from './funcionalidades/dp/infra/repositorio-asos.http';
import { RepositorioCats } from './funcionalidades/dp/aplicacao/repositorio-cats';
import { RepositorioCatsHttp } from './funcionalidades/dp/infra/repositorio-cats.http';
import { RepositorioPgr } from './funcionalidades/dp/aplicacao/repositorio-pgr';
import { RepositorioPgrHttp } from './funcionalidades/dp/infra/repositorio-pgr.http';
import { RepositorioChecklists } from './funcionalidades/dp/aplicacao/repositorio-checklists';
import { RepositorioChecklistsHttp } from './funcionalidades/dp/infra/repositorio-checklists.http';
import { RepositorioPeriodicidade } from './funcionalidades/dp/aplicacao/repositorio-periodicidade';
import { RepositorioPeriodicidadeHttp } from './funcionalidades/dp/infra/repositorio-periodicidade.http';
import { RepositorioSaudeDp } from './funcionalidades/dp/aplicacao/repositorio-saude-dp';
import { RepositorioSaudeDpHttp } from './funcionalidades/dp/infra/repositorio-saude-dp.http';
import { RepositorioPendenciasDp } from './funcionalidades/dp/aplicacao/repositorio-pendencias-dp';
import { RepositorioPendenciasDpHttp } from './funcionalidades/dp/infra/repositorio-pendencias-dp.http';

// A ordem importa: erro é o mais externo (normaliza por último), sessão vê o
// 401 cru antes da normalização e o CSRF roda em cada tentativa (inclusive a
// repetida após renovar). A API é o último, junto da rede: os demais veem a
// URL original (/auth/renovar, rotas públicas) e só ele acrescenta /api.
export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideZoneChangeDetection({ eventCoalescing: true }),
    provideRouter(routes),
    provideHttpClient(
      withInterceptors([
        interceptorErro,
        interceptoSessao,
        interceptorCsrf,
        interceptorApi,
      ]),
    ),
    { provide: RepositorioSessao, useClass: RepositorioSessaoHttp },
    { provide: RepositorioAdmissoes, useClass: RepositorioAdmissoesHttp },
    { provide: RepositorioPessoas, useClass: RepositorioPessoasHttp },
    { provide: RepositorioEmpresas, useClass: RepositorioEmpresasHttp },
    { provide: RepositorioCandidato, useClass: RepositorioCandidatoHttp },
    { provide: RepositorioInicio, useClass: RepositorioInicioHttp },
    {
      provide: RepositorioPainelPessoas,
      useClass: RepositorioPainelPessoasHttp,
    },
    { provide: RepositorioAusencias, useClass: RepositorioAusenciasHttp },
    { provide: RepositorioPonto, useClass: RepositorioPontoHttp },
    { provide: RepositorioLembretes, useClass: RepositorioLembretesHttp },
    { provide: RepositorioFolha, useClass: RepositorioFolhaHttp },
    { provide: RepositorioMestreFolha, useClass: RepositorioMestreFolhaHttp },
    {
      provide: RepositorioConvencoesFolha,
      useClass: RepositorioConvencoesFolhaHttp,
    },
    { provide: RepositorioDecimoFolha, useClass: RepositorioDecimoFolhaHttp },
    {
      provide: RepositorioRescisaoFolha,
      useClass: RepositorioRescisaoFolhaHttp,
    },
    { provide: RepositorioCustosFolha, useClass: RepositorioCustosFolhaHttp },
    {
      provide: RepositorioExportacaoFolha,
      useClass: RepositorioExportacaoFolhaHttp,
    },
    {
      provide: RepositorioCadastroPessoas,
      useClass: RepositorioCadastroPessoasHttp,
    },
    { provide: RepositorioAfastamentos, useClass: RepositorioAfastamentosHttp },
    { provide: RepositorioAsos, useClass: RepositorioAsosHttp },
    { provide: RepositorioCats, useClass: RepositorioCatsHttp },
    { provide: RepositorioPgr, useClass: RepositorioPgrHttp },
    { provide: RepositorioChecklists, useClass: RepositorioChecklistsHttp },
    {
      provide: RepositorioPeriodicidade,
      useClass: RepositorioPeriodicidadeHttp,
    },
    { provide: RepositorioSaudeDp, useClass: RepositorioSaudeDpHttp },
    { provide: RepositorioPendenciasDp, useClass: RepositorioPendenciasDpHttp },
  ],
};
