import { Controller, Get, Module } from '@nestjs/common';
import { METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants';
import { ModulesContainer, Reflector } from '@nestjs/core';
import { MetadataScanner } from '@nestjs/core/metadata-scanner';
import { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { RequestMethod } from '@nestjs/common';
import request from 'supertest';
import { randomUUID } from 'node:crypto';
import { AppModule } from '../src/app.module';
import { AuditoriaService } from '../src/auditoria/auditoria.service';
import { Publica } from '../src/auth/jwt-auth.guard';
import { type Alvo, modoDeAcessoDe } from '../src/auth/modo-de-acesso';
import { Papeis } from '../src/auth/papeis';
import { configurarApp, OPCOES_APP } from '../src/configurar-app';
import { TRANSPORTE_EMAIL } from '../src/mensageria/transporte';
import { MODULOS, ModulosService } from '../src/modulos/modulos.service';
import { apagarEscritorios } from './acesso-owner';
import {
  cookiesSessao,
  criarEscritorio,
  criarUsuario,
  csrfDe,
  login,
  ORIGEM_TESTE,
  prisma,
  tenant,
} from './auth-fixtures';

// Matriz ADMIN x ANALISTA (spec 2026-12-15, secao 12), rota por rota. E a FONTE da verdade do teste:
// rota nova no app sem linha aqui FALHA; linha aqui sem rota no app FALHA. Mudar o papel de uma rota
// exige mudar esta linha de proposito (decisao do dono).
type Classe = 'ADMIN' | 'AMBOS' | 'PUBLICA' | 'QUALQUER';
const MATRIZ: Record<string, Classe> = {
  // SaudeController
  'GET /saude': 'PUBLICA',
  // AuthController
  'POST /auth/login': 'PUBLICA',
  'POST /auth/renovar': 'PUBLICA',
  'POST /auth/sair': 'QUALQUER',
  'POST /auth/sair-de-todos': 'QUALQUER',
  'GET /auth/eu': 'QUALQUER',
  // EmpresasController
  'POST /empresas': 'ADMIN',
  'GET /empresas': 'AMBOS',
  'GET /empresas/:id': 'AMBOS',
  'GET /empresas/:id/modelo': 'AMBOS',
  'PUT /empresas/:id/perfil-contabil': 'ADMIN',
  'PUT /empresas/:id/modelo': 'ADMIN',
  // PessoasController
  'POST /pessoas': 'AMBOS',
  'POST /pessoas/buscar': 'AMBOS',
  'GET /pessoas': 'AMBOS',
  'GET /pessoas/painel': 'AMBOS',
  'GET /pessoas/vencendo': 'AMBOS',
  'GET /pessoas/:id/panorama': 'AMBOS',
  'GET /pessoas/:id': 'AMBOS',
  'PATCH /pessoas/:id': 'AMBOS',
  'POST /pessoas/:id/vinculos': 'AMBOS',
  // VinculosController
  'PATCH /vinculos/:id': 'AMBOS',
  'GET /vinculos/:id/historico': 'AMBOS',
  'GET /vinculos/:id/estabilidade': 'AMBOS',
  'GET /vinculos/:id/aviso-previo': 'AMBOS',
  'GET /vinculos/:id/excecoes': 'AMBOS',
  'GET /vinculos/:id/na-data': 'AMBOS',
  // PontoController
  'GET /ponto/hoje': 'AMBOS',
  'GET /ponto/pendencias': 'AMBOS',
  'POST /ponto/pendencias/:vinculoId/:dia/lembrar': 'AMBOS',
  'GET /ponto/banco-horas': 'AMBOS',
  'GET /ponto/feriados': 'AMBOS',
  'POST /ponto/feriados': 'AMBOS',
  'DELETE /ponto/feriados/:id': 'AMBOS',
  'GET /ponto/excecao/:empresaId': 'AMBOS',
  'PUT /ponto/excecao/:empresaId': 'ADMIN',
  'GET /ponto/excecao/:empresaId/dias': 'AMBOS',
  'GET /ponto/:vinculoId/jornada': 'AMBOS',
  'PUT /ponto/:vinculoId/jornada': 'AMBOS',
  'GET /ponto/:vinculoId/banco-horas/ajustes': 'AMBOS',
  'POST /ponto/:vinculoId/banco-horas/ajustes': 'AMBOS',
  'DELETE /ponto/:vinculoId/banco-horas/ajustes/:id': 'AMBOS',
  'GET /ponto/:vinculoId': 'AMBOS',
  'PUT /ponto/:vinculoId/:dia': 'AMBOS',
  'DELETE /ponto/:vinculoId/:dia': 'AMBOS',
  // AusenciasController
  'POST /ausencias': 'AMBOS',
  'GET /ausencias/calendario': 'AMBOS',
  'GET /ausencias': 'AMBOS',
  'PATCH /ausencias/:id': 'AMBOS',
  'POST /ausencias/:id/registrar': 'AMBOS',
  'POST /ausencias/:id/cancelar': 'AMBOS',
  // PedidosAusenciaController
  'POST /ausencias/pedidos': 'AMBOS',
  'GET /ausencias/pedidos': 'AMBOS',
  'POST /ausencias/:id/aprovar': 'AMBOS',
  'POST /ausencias/:id/recusar': 'AMBOS',
  'POST /ausencias/:id/desfazer-decisao': 'AMBOS',
  // ResumoAusenciasController
  'GET /ausencias/resumo': 'AMBOS',
  'GET /ausencias/saldos': 'AMBOS',
  // SaldoFeriasController
  'GET /vinculos/:id/saldo-ferias': 'AMBOS',
  // FeriasColetivasController
  'POST /ferias-coletivas': 'AMBOS',
  'GET /ferias-coletivas': 'AMBOS',
  'GET /ferias-coletivas/:id': 'AMBOS',
  'POST /ferias-coletivas/:id/avisos': 'AMBOS',
  'POST /ferias-coletivas/:id/aplicar': 'AMBOS',
  'POST /ferias-coletivas/:id/cancelar': 'AMBOS',
  // DpController
  'GET /dp/health': 'AMBOS',
  // AfastamentosController
  'POST /dp/afastamentos': 'AMBOS',
  'GET /dp/afastamentos': 'AMBOS',
  'GET /dp/afastamentos/:id/prazo': 'AMBOS',
  'PATCH /dp/afastamentos/:id/fim': 'AMBOS',
  'POST /dp/afastamentos/:id/prorrogacoes': 'AMBOS',
  // AsosController
  'POST /dp/asos': 'AMBOS',
  'GET /dp/asos': 'AMBOS',
  'POST /dp/asos/:id/assinar': 'ADMIN',
  'GET /dp/asos/:id/assinatura': 'AMBOS',
  'POST /dp/asos/:id/anexo': 'AMBOS',
  'GET /dp/asos/:id/anexo': 'AMBOS',
  'GET /dp/asos/:id': 'AMBOS',
  // ChecklistsController
  'GET /dp/checklists': 'AMBOS',
  'PATCH /dp/checklists/:id/passos/:codigo': 'AMBOS',
  // SaudeController
  'GET /dp/saude/ativos-sem-aso': 'AMBOS',
  // PeriodicidadeController
  'POST /dp/periodicidade/overrides': 'ADMIN',
  'GET /dp/periodicidade/overrides': 'AMBOS',
  'GET /dp/periodicidade': 'AMBOS',
  // CatsController
  'POST /dp/cats': 'AMBOS',
  'GET /dp/cats': 'AMBOS',
  'POST /dp/cats/:id/enviar': 'AMBOS',
  // PgrController
  'POST /dp/pgr': 'ADMIN',
  'PATCH /dp/pgr/:id': 'ADMIN',
  'POST /dp/pgr/:id/assinar': 'ADMIN',
  'GET /dp/pgr/:id/assinatura': 'ADMIN',
  'GET /dp/pgr': 'ADMIN',
  // CalendarioController
  'GET /dp/calendario/:empresaId/:competencia': 'AMBOS',
  'PUT /dp/calendario/:empresaId/:competencia/:codigo': 'AMBOS',
  'PUT /dp/calendario/:empresaId/:competencia/:codigo/responsavel': 'AMBOS',
  'GET /dp/desligamentos': 'AMBOS',
  'GET /dp/desligamentos/:vinculoId': 'AMBOS',
  'GET /dp/desligamentos/:vinculoId/dossie': 'AMBOS',
  'PUT /dp/desligamentos/:vinculoId/motivo': 'AMBOS',
  'PUT /dp/desligamentos/:vinculoId/pagamento': 'AMBOS',
  'PUT /dp/desligamentos/:vinculoId/estado': 'AMBOS',
  // ConferenciaController
  'GET /dp/conferencia/:empresaId/indicadores': 'AMBOS',
  'POST /dp/conferencia/:empresaId/:competencia/registro': 'AMBOS',
  'GET /dp/conferencia/:empresaId/:competencia': 'AMBOS',
  // AdmissoesController
  'POST /admissoes': 'AMBOS',
  'POST /admissoes/:id/link': 'AMBOS',
  'POST /admissoes/:id/lembrar': 'AMBOS',
  'GET /admissoes': 'AMBOS',
  'POST /admissoes/buscar': 'AMBOS',
  'GET /admissoes/indicadores': 'AMBOS',
  'GET /admissoes/inicio': 'AMBOS',
  'GET /admissoes/:id': 'AMBOS',
  'POST /admissoes/:id/documentos/:docId/aprovar': 'AMBOS',
  'POST /admissoes/:id/documentos/:docId/ilegivel': 'AMBOS',
  'PATCH /admissoes/:id/documentos/:docId/validade': 'AMBOS',
  'GET /admissoes/:id/documentos/:docId/arquivo': 'AMBOS',
  'POST /admissoes/:id/exportar': 'AMBOS',
  'POST /admissoes/:id/cancelar': 'AMBOS',
  // ConfiguracaoLembretesController
  'GET /configuracao-lembretes': 'ADMIN',
  'PUT /configuracao-lembretes': 'ADMIN',
  // LembretesEnviadosController
  'GET /lembretes-enviados': 'ADMIN',
  // MensagensController
  'GET /mensagens': 'ADMIN',
  'POST /mensagens/reenviar': 'ADMIN',
  'POST /mensagens/teste': 'ADMIN',
  // LembretesController
  'POST /lembretes': 'AMBOS',
  'GET /lembretes': 'AMBOS',
  'GET /lembretes/resumo': 'AMBOS',
  'POST /lembretes/avisar-vencidos': 'ADMIN',
  'PATCH /lembretes/:id': 'AMBOS',
  'POST /lembretes/:id/concluir': 'AMBOS',
  'POST /lembretes/:id/reabrir': 'AMBOS',
  'DELETE /lembretes/:id': 'AMBOS',
  // PendenciasRegraController
  'GET /lembretes/sugeridos': 'AMBOS',
  'POST /lembretes/sugeridos/:id/aceitar': 'AMBOS',
  'POST /lembretes/sugeridos/:id/dispensar': 'AMBOS',
  // FolhaController
  'GET /folha/health': 'AMBOS',
  // EstimativaReflexoController
  'POST /ausencias/pedidos/:id/estimativa-reflexo': 'AMBOS',
  // MestresController
  'POST /folha/mestres': 'AMBOS',
  'GET /folha/mestres/:vinculoId': 'AMBOS',
  'PUT /folha/mestres/:vinculoId': 'AMBOS',
  // CompetenciasController
  'GET /folha/competencias': 'AMBOS',
  'POST /folha/competencias': 'AMBOS',
  'POST /folha/competencias/:id/consolidar': 'AMBOS',
  'POST /folha/competencias/:id/fechar': 'AMBOS',
  'POST /folha/competencias/:id/reabrir': 'AMBOS',
  'PATCH /folha/consolidacoes/:id': 'AMBOS',
  // ConvencoesController
  'GET /folha/convencoes': 'AMBOS',
  'GET /folha/convencoes/:id': 'AMBOS',
  'POST /folha/convencoes': 'AMBOS',
  'PUT /folha/convencoes/:id': 'AMBOS',
  // LinhasController
  'POST /folha/competencias/:id/calcular': 'AMBOS',
  'GET /folha/competencias/:id/linhas': 'AMBOS',
  'GET /folha/linhas/:id/holerite': 'AMBOS',
  'POST /folha/competencias/:id/adiantamentos': 'AMBOS',
  // DescontosFolhaController: proposta AMBOS; aprovar e cancelar so ADMIN
  'POST /folha/descontos': 'AMBOS',
  'GET /folha/descontos': 'AMBOS',
  'POST /folha/descontos/:id/aprovar': 'ADMIN',
  'POST /folha/descontos/:id/cancelar': 'ADMIN',
  // DecimoController
  'GET /folha/decimo-terceiro/progressao': 'AMBOS',
  'GET /folha/decimo-terceiro/parcelas': 'AMBOS',
  'POST /folha/decimo-terceiro/parcelas': 'AMBOS',
  // RescisoesController
  'POST /folha/rescisoes/simular': 'AMBOS',
  'POST /folha/rescisoes': 'AMBOS',
  // CustosController
  'GET /folha/empresas/:empresaClienteId/custos': 'AMBOS',
  // ExportacaoFolhaController
  'POST /folha/exportacao': 'AMBOS',
  // VisaoFolhaController
  'GET /ponto/:vinculoId/visao-folha': 'AMBOS',
  // InicioController
  'GET /inicio': 'AMBOS',
  // PublicoController
  'GET /publico/admissao': 'PUBLICA',
  'PUT /publico/admissao/dados': 'PUBLICA',
  'PUT /publico/admissao/dados-folha': 'PUBLICA',
  'PUT /publico/admissao/documentos/:tipo': 'PUBLICA',
  // ConvitePublicoController
  'POST /publico/convite/aceitar': 'PUBLICA',
  // ConviteReenvioController
  'POST /convites/:usuarioId/reenviar': 'ADMIN',
  // UsuariosController
  'GET /usuarios': 'ADMIN',
  'GET /usuarios/responsaveis': 'AMBOS',
  'POST /usuarios': 'ADMIN',
  'PATCH /usuarios/:id': 'ADMIN',
  'POST /usuarios/:id/reativar': 'ADMIN',
};

// Controller so deste teste: rota SEM anotacao nenhuma. Prova o fail-closed por HTTP.
@Controller('teste-sem-anotacao')
class SemAnotacaoController {
  @Get('aberta')
  aberta() {
    return { ok: true };
  }

  @Papeis('ADMIN')
  @Get('anotada')
  anotada() {
    return { ok: true };
  }
}

// Classe @Publica com um metodo @Papeis('ADMIN'): o metodo (mais proximo) decide sozinho.
@Publica()
@Controller('teste-publica-com-papeis')
class PublicaComPapeisController {
  @Papeis('ADMIN')
  @Get('restrita')
  restrita() {
    return { ok: true };
  }

  @Get('livre')
  livre() {
    return { ok: true };
  }
}

@Module({ controllers: [SemAnotacaoController, PublicaComPapeisController] })
class SemAnotacaoModule {}

type Rota = { chave: string; classe: Classe | 'SEM_ANOTACAO' | 'OUTRA' };

function classeDe(reflector: Reflector, handler: Alvo, controller: Alvo) {
  const modo = modoDeAcessoDe(reflector, handler, controller);
  if (modo.tipo === 'PUBLICA') return 'PUBLICA';
  if (modo.tipo === 'QUALQUER_AUTENTICADO') return 'QUALQUER';
  if (modo.tipo === 'NENHUM') return 'SEM_ANOTACAO';
  const ordenados = [...modo.papeis].sort().join('+');
  if (ordenados === 'ADMIN') return 'ADMIN';
  if (ordenados === 'ADMIN+ANALISTA') return 'AMBOS';
  return 'OUTRA';
}

// Inventario REAL: todo controller registrado em qualquer modulo do app em execucao (nao depende
// do nome do arquivo). Exclui so o controller fictício deste teste.
function inventario(app: NestExpressApplication): Rota[] {
  const reflector = new Reflector();
  const scanner = new MetadataScanner();
  const rotas: Rota[] = [];
  for (const modulo of app.get(ModulesContainer).values()) {
    for (const { metatype } of modulo.controllers.values()) {
      if (
        !metatype ||
        metatype === SemAnotacaoController ||
        metatype === PublicaComPapeisController
      ) {
        continue;
      }
      const base = Reflect.getMetadata(PATH_METADATA, metatype) as string;
      const proto = metatype.prototype as Record<string, Alvo>;
      for (const nome of scanner.getAllMethodNames(proto)) {
        const handler = proto[nome];
        const metodo = Reflect.getMetadata(METHOD_METADATA, handler) as
          RequestMethod | undefined;
        if (metodo === undefined) continue;
        const caminho = Reflect.getMetadata(PATH_METADATA, handler) as string;
        const url = ('/' + [base, caminho].join('/')).replace(/\/+/g, '/');
        rotas.push({
          chave: `${RequestMethod[metodo]} ${url.length > 1 ? url.replace(/\/$/, '') : url}`,
          classe: classeDe(reflector, handler, metatype),
        });
      }
    }
  }
  return rotas;
}

const aberto = (status: number) => status !== 401 && status !== 403;
// Parametros de rota viram UUID: o guard decide antes de qualquer validacao (400/404 sao esperados).
const urlDe = (chave: string) =>
  chave.split(' ')[1].replace(/:\w+/g, () => randomUUID());
const metodoDe = (chave: string) =>
  chave.split(' ')[0].toLowerCase() as
    'get' | 'post' | 'put' | 'patch' | 'delete';

type Sessao = { cookie: string; csrf: string };
const escritorios: string[] = [];
const emails = { enviar: () => Promise.resolve() };
const email = () => `${randomUUID().slice(0, 8)}@matriz.test`;
let app: NestExpressApplication;
let admin: Sessao;
let analista: Sessao;
let emailAdminSair = '';
let emailAnalistaSair = '';

async function sessaoDe(emailUsuario: string): Promise<Sessao> {
  const res = await login(app, emailUsuario);
  expect(res.status).toBe(200);
  return { cookie: cookiesSessao(res), csrf: csrfDe(res) };
}

function chamar(chave: string, sessao?: Sessao) {
  const srv = app.getHttpServer() as Parameters<typeof request>[0];
  const req = request(srv)
    [metodoDe(chave)](urlDe(chave))
    .set('Origin', ORIGEM_TESTE);
  if (!sessao) return req.send({});
  return req
    .set('Cookie', sessao.cookie)
    .set('x-csrf-token', sessao.csrf)
    .send({});
}

beforeAll(async () => {
  const mod = await Test.createTestingModule({
    imports: [AppModule, SemAnotacaoModule],
  })
    .overrideProvider(TRANSPORTE_EMAIL)
    .useValue(emails)
    .compile();
  app = mod.createNestApplication<NestExpressApplication>(OPCOES_APP);
  configurarApp(app);
  await app.init();

  const esc = await criarEscritorio(`Matriz ${randomUUID().slice(0, 6)}`);
  escritorios.push(esc);
  const adm = await criarUsuario(esc, {
    nome: 'Admin',
    email: email(),
    papel: 'ADMIN',
  });
  const ana = await criarUsuario(esc, {
    nome: 'Analista',
    email: email(),
    papel: 'ANALISTA',
  });
  // Usuarios so para /auth/sair e /auth/sair-de-todos: derrubam a propria sessao.
  const admSair = await criarUsuario(esc, {
    nome: 'Admin sair',
    email: email(),
    papel: 'ADMIN',
  });
  const anaSair = await criarUsuario(esc, {
    nome: 'Analista sair',
    email: email(),
    papel: 'ANALISTA',
  });
  emailAdminSair = admSair.email;
  emailAnalistaSair = anaSair.email;
  // Todos os modulos ligados: o 403 do ModuloGuard nao pode se passar por 403 de papel.
  const modulos = new ModulosService(new AuditoriaService());
  await tenant.run(
    esc,
    async (tx) => {
      for (const m of MODULOS) {
        await modulos.ligar(tx, { escritorioId: esc, usuarioId: adm.id }, m);
      }
    },
    { usuarioId: adm.id },
  );
  admin = await sessaoDe(adm.email);
  analista = await sessaoDe(ana.email);
});

afterAll(async () => {
  await app.close();
  await apagarEscritorios(escritorios);
  await prisma.$disconnect();
});

describe('inventario x matriz', () => {
  it('toda rota do app tem linha na matriz e toda linha tem rota', () => {
    const chaves = inventario(app).map((r) => r.chave);
    expect(new Set(chaves).size).toBe(chaves.length);
    const naMatriz = Object.keys(MATRIZ);
    expect(chaves.filter((c) => !(c in MATRIZ)).sort()).toEqual([]);
    expect(naMatriz.filter((c) => !chaves.includes(c)).sort()).toEqual([]);
  });

  it('a anotacao de cada rota e a da matriz (nenhuma sem anotacao)', () => {
    const divergentes = inventario(app)
      .filter((r) => MATRIZ[r.chave] !== r.classe)
      .map((r) => `${r.chave}: anotada ${r.classe}, matriz ${MATRIZ[r.chave]}`);
    expect(divergentes).toEqual([]);
  });
});

describe('comportamento por HTTP, rota a rota', () => {
  it.each(Object.entries(MATRIZ))('%s (%s)', async (chave, classe) => {
    const semCookie = await chamar(chave);
    if (classe === 'PUBLICA') {
      // Publica: sem cookie nao e barrada pelo guard de papel. 401 so de credencial (login, renovar).
      expect(semCookie.status).not.toBe(403);
      if (!['POST /auth/login', 'POST /auth/renovar'].includes(chave)) {
        expect(semCookie.status).not.toBe(401);
      }
      return;
    }
    expect(semCookie.status).toBe(401);
    const daAutenticacaoPropria =
      classe === 'QUALQUER' && chave.startsWith('POST');
    const sessaoAdmin = daAutenticacaoPropria
      ? await sessaoDe(emailAdminSair)
      : admin;
    const sessaoAnalista = daAutenticacaoPropria
      ? await sessaoDe(emailAnalistaSair)
      : analista;
    const doAdmin = await chamar(chave, sessaoAdmin);
    expect(aberto(doAdmin.status)).toBe(true);
    const doAnalista = await chamar(chave, sessaoAnalista);
    if (classe === 'ADMIN') expect(doAnalista.status).toBe(403);
    else expect(aberto(doAnalista.status)).toBe(true);
  });
});

describe('fail-closed por HTTP', () => {
  it('rota sem anotacao: 403 para ADMIN e para ANALISTA, 401 sem cookie', async () => {
    const srv = app.getHttpServer() as Parameters<typeof request>[0];
    const com = (s: Sessao) =>
      request(srv)
        .get('/teste-sem-anotacao/aberta')
        .set('Origin', ORIGEM_TESTE)
        .set('Cookie', s.cookie);
    expect((await com(admin)).status).toBe(403);
    expect((await com(analista)).status).toBe(403);
    expect((await request(srv).get('/teste-sem-anotacao/aberta')).status).toBe(
      401,
    );
  });

  it('controle: rota anotada no mesmo controller passa para ADMIN (o 403 acima e da falta de anotacao)', async () => {
    const srv = app.getHttpServer() as Parameters<typeof request>[0];
    const res = await request(srv)
      .get('/teste-sem-anotacao/anotada')
      .set('Origin', ORIGEM_TESTE)
      .set('Cookie', admin.cookie);
    expect(res.status).toBe(200);
  });
});

describe('o alvo mais proximo vence, por HTTP (classe @Publica + metodo @Papeis)', () => {
  const srv = () => app.getHttpServer() as Parameters<typeof request>[0];
  const get = (url: string, s?: Sessao) => {
    const req = request(srv()).get(url).set('Origin', ORIGEM_TESTE);
    return s ? req.set('Cookie', s.cookie) : req;
  };

  it('metodo @Papeis("ADMIN"): sem cookie 401, ANALISTA 403, ADMIN passa', async () => {
    const url = '/teste-publica-com-papeis/restrita';
    expect((await get(url)).status).toBe(401);
    expect((await get(url, analista)).status).toBe(403);
    expect((await get(url, admin)).status).toBe(200);
  });

  it('controle: metodo sem anotacao herda a classe @Publica (sem cookie, 200)', async () => {
    expect((await get('/teste-publica-com-papeis/livre')).status).toBe(200);
  });
});
