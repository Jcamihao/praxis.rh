import { randomUUID } from 'node:crypto';
import { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { ROTAS_LIVRES_EM_SOMENTE_LEITURA } from '../src/auth/rotas-livres-somente-leitura';
import { apagarEscritorios, comoOwner } from './acesso-owner';
import {
  criarApp,
  criarEscritorio,
  criarUsuario,
  cookiesSessao,
  csrfDe,
  login,
  ORIGEM_TESTE,
} from './auth-fixtures';

// SOMENTE_LEITURA contra a TABELA REAL de rotas do app: toda rota de escrita responde 402, exceto
// as publicas (sem sessao) e as da lista livre. Rota nova de escrita sem decisao aqui FALHA.
const DIA_MS = 24 * 60 * 60 * 1000;
const sufixo = randomUUID().slice(0, 8);
const ROTAS_PUBLICAS_DE_ESCRITA = [
  'POST /auth/login',
  'POST /auth/renovar',
  'PUT /publico/admissao/dados',
  'PUT /publico/admissao/dados-folha',
  'PUT /publico/admissao/documentos/:tipo',
  'POST /publico/convite/aceitar',
];
const METODOS_DE_ESCRITA = ['POST', 'PUT', 'PATCH', 'DELETE'];

type Sessao = { cookie: string; csrf: string };
type Camada = { route?: { path: string; methods: Record<string, boolean> } };
let app: NestExpressApplication;
let escritorioId: string;
let email: string;

function rotasDoApp(): string[] {
  const roteador = (
    app.getHttpAdapter().getInstance() as { router: { stack: Camada[] } }
  ).router;
  const chaves = new Set<string>();
  for (const { route } of roteador.stack) {
    if (!route) continue;
    for (const metodo of Object.keys(route.methods)) {
      chaves.add(`${metodo.toUpperCase()} ${route.path}`);
    }
  }
  return [...chaves];
}

const urlDe = (chave: string) =>
  chave.split(' ')[1].replace(/:\w+/g, () => randomUUID());

async function entrar(): Promise<Sessao> {
  const res = await login(app, email).expect(200);
  return { cookie: cookiesSessao(res), csrf: csrfDe(res) };
}

async function chamar(
  sessao: Sessao,
  chave: string,
): Promise<request.Response> {
  const [metodo] = chave.split(' ');
  const agente = request(app.getHttpServer());
  const req = {
    GET: agente.get.bind(agente),
    POST: agente.post.bind(agente),
    PUT: agente.put.bind(agente),
    PATCH: agente.patch.bind(agente),
    DELETE: agente.delete.bind(agente),
  }[metodo]!(urlDe(chave));
  return req
    .set('Origin', ORIGEM_TESTE)
    .set('Cookie', sessao.cookie)
    .set('x-csrf-token', sessao.csrf)
    .send(metodo === 'GET' ? undefined : {});
}

describe('cobranca: SOMENTE_LEITURA na tabela real de rotas', () => {
  beforeAll(async () => {
    app = await criarApp();
    escritorioId = await criarEscritorio(`cobr-sl-${sufixo}`);
    email = (
      await criarUsuario(escritorioId, {
        nome: 'Adm SL',
        email: `cobr-sl-${sufixo}@teste.test`,
        papel: 'ADMIN',
      })
    ).email;
    const vencimentoEm = new Date(
      Date.parse(new Date().toISOString().slice(0, 10) + 'T00:00:00Z') -
        3 * DIA_MS,
    );
    await comoOwner(async (tx) => {
      const assinatura = await tx.assinatura.create({
        data: { escritorioId, plano: 'STARTER', situacao: 'ATIVA' },
      });
      await tx.fatura.create({
        data: {
          assinaturaId: assinatura.id,
          escritorioId,
          competencia: vencimentoEm,
          valorCentavos: 9900,
          vencimentoEm,
          situacao: 'ABERTA',
          urlPagamento: 'https://pagamento.test/sl',
        },
      });
    }, escritorioId);
  });

  afterAll(async () => {
    await comoOwner(async (tx) => {
      await tx.fatura.deleteMany({ where: { escritorioId } });
      await tx.assinatura.deleteMany({ where: { escritorioId } });
    }, escritorioId);
    await apagarEscritorios([escritorioId]);
    await app?.close();
  });

  it('a lista livre e as publicas existem de verdade na tabela de rotas', () => {
    const rotas = rotasDoApp();
    for (const chave of [
      ...ROTAS_LIVRES_EM_SOMENTE_LEITURA,
      ...ROTAS_PUBLICAS_DE_ESCRITA,
    ]) {
      expect(rotas).toContain(chave);
    }
  });

  it('a lista livre e exatamente sair, as exportacoes e as buscas/simulacoes que so leem', () => {
    expect([...ROTAS_LIVRES_EM_SOMENTE_LEITURA].sort()).toEqual([
      'POST /admissoes/:id/exportar',
      'POST /admissoes/buscar',
      'POST /auth/sair',
      'POST /auth/sair-de-todos',
      'POST /folha/exportacao',
      'POST /folha/rescisoes/simular',
      'POST /pessoas/buscar',
    ]);
  });

  it('toda rota de escrita (POST/PUT/PATCH/DELETE) autenticada responde 402, exceto as livres', async () => {
    const sessao = await entrar();
    const escritas = rotasDoApp().filter(
      (chave) =>
        METODOS_DE_ESCRITA.includes(chave.split(' ')[0]) &&
        !ROTAS_PUBLICAS_DE_ESCRITA.includes(chave) &&
        !ROTAS_LIVRES_EM_SOMENTE_LEITURA.includes(chave),
    );
    expect(escritas.length).toBeGreaterThan(80);
    const falhas: string[] = [];
    for (const chave of escritas) {
      const res = await chamar(sessao, chave);
      const corpo = res.body as { codigo?: string };
      if (res.status !== 402 || corpo.codigo !== 'ASSINATURA_SOMENTE_LEITURA') {
        falhas.push(`${chave} -> ${res.status}`);
      }
    }
    expect(falhas).toEqual([]);
  }, 120000);

  it('nenhuma rota GET responde 402 em SOMENTE_LEITURA', async () => {
    const sessao = await entrar();
    const leituras = rotasDoApp().filter((chave) => chave.startsWith('GET '));
    expect(leituras.length).toBeGreaterThan(40);
    const falhas: string[] = [];
    for (const chave of leituras) {
      const res = await chamar(sessao, chave);
      if (res.status === 402) falhas.push(chave);
    }
    expect(falhas).toEqual([]);
  }, 120000);

  it.each(ROTAS_LIVRES_EM_SOMENTE_LEITURA)(
    'rota livre %s nao responde 402',
    async (chave) => {
      const sessao = await entrar();
      const res = await chamar(sessao, chave);
      expect(res.status).not.toBe(402);
    },
  );
});
