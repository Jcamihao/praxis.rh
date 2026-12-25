import type { Routes } from '@angular/router';
import { Moldura } from './compartilhado/moldura/moldura';
import { TelaDetalheAdmissao } from './funcionalidades/admissoes/apresentacao/tela-detalhe-admissao/tela-detalhe-admissao';
import { TelaNovaAdmissao } from './funcionalidades/admissoes/apresentacao/tela-nova-admissao/tela-nova-admissao';
import { TelaListaEmpresas } from './funcionalidades/empresas/apresentacao/tela-lista-empresas/tela-lista-empresas';
import { TelaModeloEmpresa } from './funcionalidades/empresas/apresentacao/tela-modelo-empresa/tela-modelo-empresa';
import {
  exigeModulo,
  exigeAdmin,
  exigeSessao,
  rotaInicial,
} from './funcionalidades/auth/apresentacao/guardas';
import { TelaSemAcesso } from './funcionalidades/auth/apresentacao/tela-sem-acesso/tela-sem-acesso';
import { TelaLogin } from './funcionalidades/auth/apresentacao/tela-login/tela-login';

import {
  capturarTokenDoLink,
  capturarTokenEm,
} from './funcionalidades/candidato/apresentacao/guarda-token';

const capturarTokenDoConvite = capturarTokenEm('/convite');

const carregarTelaUsuarios = () =>
  import('./funcionalidades/usuarios/apresentacao/tela-usuarios/tela-usuarios').then(
    (modulo) => modulo.TelaUsuarios,
  );
const carregarTelaConvite = () =>
  import('./funcionalidades/convite/apresentacao/tela-convite/tela-convite').then(
    (modulo) => modulo.TelaConvite,
  );

// Telas novas da etapa 3 carregam sob demanda: o bundle inicial já está perto do orçamento.
const carregarTelaPonto = () =>
  import('./funcionalidades/ponto/apresentacao/tela-ponto/tela-ponto').then(
    (modulo) => modulo.TelaPonto,
  );
const carregarTelaPontoPessoa = () =>
  import('./funcionalidades/ponto/apresentacao/tela-ponto-pessoa/tela-ponto-pessoa').then(
    (modulo) => modulo.TelaPontoPessoa,
  );
const carregarTelaFeriados = () =>
  import('./funcionalidades/ponto/apresentacao/tela-feriados/tela-feriados').then(
    (modulo) => modulo.TelaFeriados,
  );
const carregarTelaFolhaCompetencias = () =>
  import('./funcionalidades/folha/apresentacao/tela-folha-competencias/tela-folha-competencias').then(
    (modulo) => modulo.TelaFolhaCompetencias,
  );
const carregarTelaFolhaCompetencia = () =>
  import('./funcionalidades/folha/apresentacao/tela-folha-competencia/tela-folha-competencia').then(
    (modulo) => modulo.TelaFolhaCompetencia,
  );
const carregarTelaFolhaLinhas = () =>
  import('./funcionalidades/folha/apresentacao/tela-folha-linhas/tela-folha-linhas').then(
    (modulo) => modulo.TelaFolhaLinhas,
  );
const carregarTelaFolhaConvencoes = () =>
  import('./funcionalidades/folha/apresentacao/tela-folha-convencoes/tela-folha-convencoes').then(
    (modulo) => modulo.TelaFolhaConvencoes,
  );
const carregarTelaFolhaHolerite = () =>
  import('./funcionalidades/folha/apresentacao/tela-folha-holerite/tela-folha-holerite').then(
    (modulo) => modulo.TelaFolhaHolerite,
  );
const carregarTelaFolhaDecimo = () =>
  import('./funcionalidades/folha/apresentacao/tela-folha-decimo/tela-folha-decimo').then(
    (modulo) => modulo.TelaFolhaDecimo,
  );
const carregarTelaFolhaRescisao = () =>
  import('./funcionalidades/folha/apresentacao/tela-folha-rescisao/tela-folha-rescisao').then(
    (modulo) => modulo.TelaFolhaRescisao,
  );
const carregarTelaFolhaCustos = () =>
  import('./funcionalidades/folha/apresentacao/tela-folha-custos/tela-folha-custos').then(
    (modulo) => modulo.TelaFolhaCustos,
  );
const carregarTelaAusencias = () =>
  import('./funcionalidades/ausencias/apresentacao/tela-ausencias/tela-ausencias').then(
    (modulo) => modulo.TelaAusencias,
  );

// Início e Pessoas também carregam sob demanda, pelo mesmo motivo.
const carregarTelaInicio = () =>
  import('./funcionalidades/inicio/apresentacao/tela-inicio/tela-inicio').then(
    (modulo) => modulo.TelaInicio,
  );
const carregarTelaPessoas = () =>
  import('./funcionalidades/pessoas/apresentacao/tela-pessoas/tela-pessoas').then(
    (modulo) => modulo.TelaPessoas,
  );

// Telas de cadastro e lembretes também carregam sob demanda (orçamento do bundle inicial).
const carregarTelaPessoaNova = () =>
  import('./funcionalidades/pessoas/apresentacao/tela-pessoa-nova/tela-pessoa-nova').then(
    (modulo) => modulo.TelaPessoaNova,
  );
const carregarTelaPessoaDetalhe = () =>
  import('./funcionalidades/pessoas/apresentacao/tela-pessoa-detalhe/tela-pessoa-detalhe').then(
    (modulo) => modulo.TelaPessoaDetalhe,
  );
const carregarTelaLembretes = () =>
  import('./funcionalidades/lembretes/apresentacao/tela-lembretes/tela-lembretes').then(
    (modulo) => modulo.TelaLembretes,
  );

const carregarTelaCandidato = () =>
  import('./funcionalidades/candidato/apresentacao/tela-candidato/tela-candidato').then(
    (modulo) => modulo.TelaCandidato,
  );

export const routes: Routes = [
  { path: 'login', component: TelaLogin },
  // Fora da moldura e sem sessão: o 402 TESTE_ENCERRADO leva para cá.
  {
    path: 'teste-encerrado',
    loadComponent: () =>
      import('./funcionalidades/auth/apresentacao/tela-teste-encerrado/tela-teste-encerrado').then(
        (modulo) => modulo.TelaTesteEncerrado,
      ),
  },
  // Fora da moldura: conta atrasada ou cancelada (402). O código e o link de pagamento vêm no estado.
  {
    path: 'assinatura-suspensa',
    loadComponent: () =>
      import('./funcionalidades/auth/apresentacao/tela-assinatura-suspensa/tela-assinatura-suspensa').then(
        (modulo) => modulo.TelaAssinaturaSuspensa,
      ),
  },
  // Fora da moldura e sem sessão: o candidato não tem login.
  {
    path: 'admissao/:token',
    canActivate: [capturarTokenDoLink],
    loadComponent: carregarTelaCandidato,
  },
  { path: 'admissao', loadComponent: carregarTelaCandidato },
  // Convite também fora da moldura e sem sessão; o token sai da URL do mesmo jeito.
  {
    path: 'convite/:token',
    canActivate: [capturarTokenDoConvite],
    loadComponent: carregarTelaConvite,
  },
  { path: 'convite', loadComponent: carregarTelaConvite },
  {
    path: '',
    component: Moldura,
    canActivate: [exigeSessao],
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'inicio' },
      {
        path: 'inicio',
        canActivate: [rotaInicial],
        loadComponent: carregarTelaInicio,
      },
      {
        path: 'pessoas',
        canActivate: [exigeModulo('PESSOAS')],
        children: [
          { path: '', loadComponent: carregarTelaPessoas },
          // "nova" antes de ":id": senão cairia no detalhe.
          { path: 'nova', loadComponent: carregarTelaPessoaNova },
          { path: ':id', loadComponent: carregarTelaPessoaDetalhe },
        ],
      },
      {
        path: 'admissoes',
        canActivate: [exigeModulo('ADMISSAO')],
        children: [
          {
            path: '',
            loadComponent: () =>
              import('./funcionalidades/admissoes/apresentacao/tela-lista-admissoes/tela-lista-admissoes').then(
                (modulo) => modulo.TelaListaAdmissoes,
              ),
          },
          { path: 'nova', component: TelaNovaAdmissao },
          {
            path: 'inicio',
            loadComponent: () =>
              import('./funcionalidades/admissoes/apresentacao/tela-inicio-admissoes/tela-inicio-admissoes').then(
                (m) => m.TelaInicioAdmissoes,
              ),
          },
          { path: ':id', component: TelaDetalheAdmissao },
        ],
      },
      {
        path: 'ponto',
        canActivate: [exigeModulo('PONTO')],
        children: [
          { path: '', loadComponent: carregarTelaPonto },
          // "feriados" antes de ":vinculoId": senão cairia no ponto da pessoa.
          { path: 'feriados', loadComponent: carregarTelaFeriados },
          { path: ':vinculoId', loadComponent: carregarTelaPontoPessoa },
          // Rodada 3: jornada e banco de horas são abas da tela da pessoa, cada uma com URL própria.
          {
            path: ':vinculoId/jornada',
            loadComponent: carregarTelaPontoPessoa,
            data: { aba: 'jornada' },
          },
          {
            path: ':vinculoId/banco',
            loadComponent: carregarTelaPontoPessoa,
            data: { aba: 'banco' },
          },
        ],
      },
      {
        path: 'folha',
        canActivate: [exigeModulo('FOLHA')],
        children: [
          { path: '', loadComponent: carregarTelaFolhaCompetencias },
          {
            path: 'competencias/:id',
            loadComponent: carregarTelaFolhaCompetencia,
          },
          { path: 'convencoes', loadComponent: carregarTelaFolhaConvencoes },
          { path: 'decimo-terceiro', loadComponent: carregarTelaFolhaDecimo },
          { path: 'rescisao', loadComponent: carregarTelaFolhaRescisao },
          { path: 'custos', loadComponent: carregarTelaFolhaCustos },
          {
            path: 'competencias/:id/linhas',
            loadComponent: carregarTelaFolhaLinhas,
          },
          {
            path: 'competencias/:id/linhas/:linhaId/holerite',
            loadComponent: carregarTelaFolhaHolerite,
          },
        ],
      },
      {
        path: 'dp',
        canActivate: [exigeModulo('DP')],
        loadChildren: () =>
          import('./funcionalidades/dp/rotas-dp').then(
            (modulo) => modulo.ROTAS_DP,
          ),
      },
      {
        path: 'ausencias',
        canActivate: [exigeModulo('FERIAS')],
        loadComponent: carregarTelaAusencias,
      },
      // Férias coletivas carrega sob demanda com os próprios providers (orçamento do bundle).
      {
        path: 'ferias-coletivas',
        canActivate: [exigeModulo('FERIAS')],
        loadChildren: () =>
          import('./funcionalidades/coletivas/rotas-coletivas').then(
            (modulo) => modulo.ROTAS_FERIAS_COLETIVAS,
          ),
      },
      {
        path: 'configuracoes',
        canActivate: [exigeModulo('ADMISSAO'), exigeAdmin],
        loadComponent: () =>
          import('./funcionalidades/admissoes/apresentacao/tela-configuracoes/tela-configuracoes').then(
            (m) => m.TelaConfiguracoes,
          ),
      },
      // Lembretes não depende de módulo: vale para qualquer escritório.
      { path: 'lembretes', loadComponent: carregarTelaLembretes },
      {
        path: 'usuarios',
        canActivate: [exigeAdmin],
        loadComponent: carregarTelaUsuarios,
      },
      { path: 'sem-acesso', component: TelaSemAcesso },
      {
        path: 'empresas',
        canActivate: [exigeModulo('ADMISSAO')],
        children: [
          { path: '', component: TelaListaEmpresas },
          { path: ':id/modelo', component: TelaModeloEmpresa },
          {
            path: ':id/perfil-fiscal',
            loadComponent: () =>
              import('./funcionalidades/empresas/apresentacao/tela-perfil-fiscal-empresa/tela-perfil-fiscal-empresa').then(
                (m) => m.TelaPerfilFiscalEmpresa,
              ),
          },
        ],
      },
    ],
  },
  { path: '**', redirectTo: '' },
];
