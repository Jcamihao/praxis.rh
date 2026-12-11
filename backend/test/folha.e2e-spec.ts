import { randomUUID } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { AuditoriaService } from '../src/auditoria/auditoria.service';
import { PessoasService } from '../src/pessoas/pessoas.service';
import { MODULOS, ModulosService } from '../src/modulos/modulos.service';
import { apagarEscritorios } from './acesso-owner';
import {
  ORIGEM_TESTE,
  cookiesSessao,
  criarApp,
  criarEscritorio,
  criarUsuario,
  csrfDe,
  login,
  prisma,
  tenant,
} from './auth-fixtures';

// Task 15 do plano: o portao do modulo FOLHA fecha toda a superficie quando desligado;
// DINHEIRO nao existe no catalogo de modulos (o app nao paga — a folha calcula e o
// contador paga); escritorio nunca ve o do outro (404 em toda rota central); e nenhuma
// resposta das rotas centrais carrega campo de pagamento. O "nao-admin nao abre a
// rotacao" e provado estatico em folha-sem-dinheiro.e2e-spec.ts: nenhum controller
// expoe ligar/desligar — abrir rotacao so acontece pelo ModulosService.
type Sessao = { cookie: string; csrf: string };

const modulos = new ModulosService(new AuditoriaService());
const PROIBIDA = /pagamento|pagar|pago|pix|boleto|transfer|dinheiro|extrato/i;

let app: NestExpressApplication;
let escritorios: string[];
let adminA: Sessao;
let analistaA: Sessao;
let adminB: Sessao;
let semFolha: Sessao;
let empresaA: string;
let vinculoA: string;
let competenciaA: string;
let consolidacaoA: string;

async function entrar(email: string): Promise<Sessao> {
  const res = await login(app, email).expect(200);
  return { cookie: cookiesSessao(res), csrf: csrfDe(res) };
}

function enviar(
  metodo: 'post' | 'patch' | 'put',
  url: string,
  sessao: Sessao,
  corpo = {},
) {
  return request(app.getHttpServer())
    [metodo](url)
    .set('Origin', ORIGEM_TESTE)
    .set('Cookie', sessao.cookie)
    .set('x-csrf-token', sessao.csrf)
    .send(corpo);
}

function ler(url: string, sessao: Sessao) {
  return request(app.getHttpServer())
    .get(url)
    .set('Origin', ORIGEM_TESTE)
    .set('Cookie', sessao.cookie);
}

function chamar(
  metodo: 'get' | 'post' | 'patch' | 'put',
  url: string,
  sessao: Sessao,
) {
  return metodo === 'get' ? ler(url, sessao) : enviar(metodo, url, sessao);
}

function mensagem(res: request.Response): string {
  return (res.body as { message?: string }).message ?? '';
}

function corpo<T>(res: request.Response): T {
  return res.body as T;
}

function coletarChaves(obj: unknown, vistas: string[] = []): string[] {
  if (Array.isArray(obj)) {
    for (const item of obj) coletarChaves(item, vistas);
  } else if (obj && typeof obj === 'object') {
    for (const [chave, valor] of Object.entries(
      obj as Record<string, unknown>,
    )) {
      vistas.push(chave);
      coletarChaves(valor, vistas);
    }
  }
  return vistas;
}

beforeAll(async () => {
  app = await criarApp();
  const emailA = `gate-a-${randomUUID()}@teste.com`;
  const emailAnalista = `gate-analista-${randomUUID()}@teste.com`;
  const emailB = `gate-b-${randomUUID()}@teste.com`;
  const emailC = `gate-c-${randomUUID()}@teste.com`;
  const a = await criarEscritorio('Gate A');
  const b = await criarEscritorio('Gate B');
  const c = await criarEscritorio('Gate C sem folha');
  escritorios = [a, b, c];
  const usuarioA = (
    await criarUsuario(a, { nome: 'Adm A', email: emailA, papel: 'ADMIN' })
  ).id;
  await criarUsuario(a, {
    nome: 'Analista A',
    email: emailAnalista,
    papel: 'ANALISTA',
  });
  const usuarioB = (
    await criarUsuario(b, { nome: 'Adm B', email: emailB, papel: 'ADMIN' })
  ).id;
  await criarUsuario(c, { nome: 'Adm C', email: emailC, papel: 'ADMIN' });
  await tenant.run(
    a,
    async (tx) => {
      await modulos.ligar(
        tx,
        { escritorioId: a, usuarioId: usuarioA },
        'PESSOAS',
      );
      await modulos.ligar(
        tx,
        { escritorioId: a, usuarioId: usuarioA },
        'PONTO',
      );
      await modulos.ligar(
        tx,
        { escritorioId: a, usuarioId: usuarioA },
        'FOLHA',
      );
      const empresa = await tx.empresaCliente.create({
        data: { escritorioId: a, nome: 'Empresa Gate', cnpj: '11222333000220' },
      });
      empresaA = empresa.id;
      const pessoa = {
        id: (
          await app
            .get(PessoasService, { strict: false })
            .criar(a, usuarioA, 'Trabalhador Gate')
        ).id,
      };
      const vinculo = await tx.vinculo.create({
        data: {
          escritorioId: a,
          empresaClienteId: empresa.id,
          pessoaId: pessoa.id,
          cargo: 'Auxiliar',
          dataAdmissao: new Date('2025-01-02T00:00:00Z'),
          criadoPorId: usuarioA,
        },
      });
      vinculoA = vinculo.id;
      await tx.jornadaVinculo.create({
        data: {
          escritorioId: a,
          vinculoId: vinculo.id,
          entradaPrevistaMin: 540,
          jornadaDiariaMin: 480,
          diasUteis: 62,
        },
      });
    },
    { usuarioId: usuarioA },
  );
  await tenant.run(
    b,
    async (tx) => {
      await modulos.ligar(
        tx,
        { escritorioId: b, usuarioId: usuarioB },
        'PESSOAS',
      );
      await modulos.ligar(
        tx,
        { escritorioId: b, usuarioId: usuarioB },
        'FOLHA',
      );
      await tx.empresaCliente.create({
        data: {
          escritorioId: b,
          nome: 'Empresa Gate B',
          cnpj: '11222333000239',
        },
      });
    },
    { usuarioId: usuarioB },
  );
  // C so tem PESSOAS: e o escritorio com o portao do modulo fechado.
  adminA = await entrar(emailA);
  analistaA = await entrar(emailAnalista);
  adminB = await entrar(emailB);
  semFolha = await entrar(emailC);

  await request(app.getHttpServer())
    .put(`/folha/mestres/${vinculoA}`)
    .set('Origin', ORIGEM_TESTE)
    .set('Cookie', adminA.cookie)
    .set('x-csrf-token', adminA.csrf)
    .send({
      cbo: '415105',
      salario: { valorCentavos: 500_000, desde: '2025-01-02' },
    })
    .expect(200);
  const aberta = await enviar('post', '/folha/competencias', adminA, {
    empresaClienteId: empresaA,
    ano: 2026,
    mes: 5,
  }).expect(201);
  competenciaA = corpo<{ id: string }>(aberta).id;
});

afterAll(async () => {
  await app?.close();
  await apagarEscritorios(escritorios);
  await prisma.$disconnect();
});

const uuid = randomUUID();
const ROTAS_CENTRAIS: ['get' | 'post' | 'patch' | 'put', string][] = [
  ['get', '/folha/health'],
  ['get', `/folha/competencias?empresaClienteId=${uuid}&ano=2026&mes=5`],
  ['post', '/folha/competencias'],
  ['post', `/folha/competencias/${uuid}/consolidar`],
  ['post', `/folha/competencias/${uuid}/calcular`],
  ['post', `/folha/competencias/${uuid}/fechar`],
  ['post', `/folha/competencias/${uuid}/reabrir`],
  ['post', `/folha/competencias/${uuid}/adiantamentos`],
  ['get', `/folha/competencias/${uuid}/linhas`],
  ['patch', `/folha/consolidacoes/${uuid}`],
  ['get', `/folha/mestres/${uuid}`],
  ['put', `/folha/mestres/${uuid}`],
  ['get', '/folha/convencoes'],
  ['post', '/folha/convencoes'],
  ['put', `/folha/convencoes/${uuid}`],
  ['get', `/folha/empresas/${uuid}/custos?ano=2026`],
  [
    'get',
    `/folha/decimo-terceiro/progressao?empresaClienteId=${uuid}&ano=2026`,
  ],
  ['get', `/folha/decimo-terceiro/parcelas?empresaClienteId=${uuid}&ano=2026`],
  ['post', '/folha/decimo-terceiro/parcelas'],
  ['post', '/folha/rescisoes/simular'],
  ['post', '/folha/rescisoes'],
];

it('modulo desligado: TODA superficie da folha responde 403', async () => {
  expect(ROTAS_CENTRAIS.length).toBeGreaterThanOrEqual(18);
  for (const [metodo, url] of ROTAS_CENTRAIS) {
    const res = await chamar(metodo, url, semFolha).expect(403);
    expect({ url, message: mensagem(res) }).toEqual({
      url,
      message: 'Modulo nao contratado',
    });
  }
});

it('DINHEIRO nao existe no catalogo: a rotacao de dinheiro nao pode ser ligada', async () => {
  expect(MODULOS).toEqual([
    'PESSOAS',
    'ADMISSAO',
    'FERIAS',
    'PONTO',
    'FOLHA',
    'DP',
  ]);
  await expect(
    modulos.ligar(
      null as never,
      { escritorioId: uuid, usuarioId: uuid },
      'DINHEIRO' as never,
    ),
  ).rejects.toThrow('modulo invalido');
});

it('analista usa a folha com o modulo ligado (o portao e o modulo, nao o papel)', async () => {
  await ler('/folha/health', analistaA).expect(200);
});

it('consolida e calcula a competencia do A (base dos testes de resposta)', async () => {
  const consol = await enviar(
    'post',
    `/folha/competencias/${competenciaA}/consolidar`,
    adminA,
  ).expect(201);
  consolidacaoA = corpo<{ consolidacoes: { id: string }[] }>(consol)
    .consolidacoes[0].id;
  const calc = await enviar(
    'post',
    `/folha/competencias/${competenciaA}/calcular`,
    adminA,
  );
  if (calc.status !== 201)
    throw new Error(`calcular: ${JSON.stringify(calc.body)}`);
  expect(calc.status).toBe(201);
});

it('outro escritorio nao ve nem muta nada do A: 404 em toda rota central', async () => {
  const alvo = `/folha/competencias/${competenciaA}`;
  await ler(`${alvo}/linhas`, adminB).expect(404);
  await enviar('post', `${alvo}/calcular`, adminB).expect(404);
  await enviar('post', `${alvo}/consolidar`, adminB).expect(404);
  await enviar('post', `${alvo}/fechar`, adminB).expect(404);
  await enviar('post', `${alvo}/reabrir`, adminB, {
    motivo: 'tentativa de outro escritorio',
  }).expect(404);
  await enviar('post', `${alvo}/adiantamentos`, adminB, {
    vinculoId: vinculoA,
    valorCentavos: 10_000,
  }).expect(404);
  await enviar('patch', `/folha/consolidacoes/${consolidacaoA}`, adminB, {
    faltasInjustificadas: 1,
  }).expect(404);
  await enviar('post', '/folha/competencias', adminB, {
    empresaClienteId: empresaA,
    ano: 2026,
    mes: 8,
  }).expect(404);
  await ler(`/folha/mestres/${vinculoA}`, adminB).expect(404);
  await enviar('put', `/folha/mestres/${vinculoA}`, adminB, {
    cbo: '415105',
    salario: { valorCentavos: 100, desde: '2025-01-02' },
  }).expect(404);
  await ler(`/folha/empresas/${empresaA}/custos?ano=2026`, adminB).expect(404);
  await ler(
    `/folha/decimo-terceiro/progressao?empresaClienteId=${empresaA}&ano=2026`,
    adminB,
  ).expect(404);
  await enviar('post', '/folha/decimo-terceiro/parcelas', adminB, {
    vinculoId: vinculoA,
    ano: 2026,
    parcela: 1,
  }).expect(404);
  await enviar('post', '/folha/rescisoes/simular', adminB, {
    vinculoId: vinculoA,
    tipo: 'SEM_JUSTA_CAUSA',
    aviso: 'TRABALHADO',
    dataDesligamento: '2026-06-15',
    saldoSalariosDias: 15,
    feriasVencidasDias: 0,
    feriasVencidasForaDoConcessivo: false,
    avosFeriasProporcionais: 5,
    saldoFgtsCentavos: 0,
  }).expect(404);
});

it('rotas centrais respondem sem nenhum campo de pagamento', async () => {
  const respostas: request.Response[] = [];
  respostas.push(
    await ler(
      `/folha/competencias?empresaClienteId=${empresaA}&ano=2026`,
      adminA,
    ).expect(200),
  );
  respostas.push(await ler(`${alvoLinhas()}`, adminA).expect(200));
  respostas.push(
    await enviar(
      'post',
      `/folha/competencias/${competenciaA}/adiantamentos`,
      adminA,
      { vinculoId: vinculoA, valorCentavos: 50_000 },
    ).expect(201),
  );
  respostas.push(
    await enviar(
      'post',
      `/folha/competencias/${competenciaA}/calcular`,
      adminA,
    ).expect(201),
  );
  respostas.push(
    await enviar(
      'post',
      `/folha/competencias/${competenciaA}/fechar`,
      adminA,
    ).expect(201),
  );
  respostas.push(
    await ler(`/folha/empresas/${empresaA}/custos?ano=2026`, adminA).expect(
      200,
    ),
  );
  respostas.push(
    await ler(
      `/folha/decimo-terceiro/progressao?empresaClienteId=${empresaA}&ano=2026`,
      adminA,
    ).expect(200),
  );
  const simular = await enviar('post', '/folha/rescisoes/simular', adminA, {
    vinculoId: vinculoA,
    tipo: 'SEM_JUSTA_CAUSA',
    aviso: 'TRABALHADO',
    dataDesligamento: '2026-06-15',
    saldoSalariosDias: 15,
    feriasVencidasDias: 0,
    feriasVencidasForaDoConcessivo: false,
    avosFeriasProporcionais: 5,
    saldoFgtsCentavos: 0,
  });
  expect([201, 422]).toContain(simular.status);
  respostas.push(simular);

  const vistas: string[] = [];
  for (const res of respostas) coletarChaves(res.body, vistas);
  expect(vistas.length).toBeGreaterThan(30);
  expect(vistas.filter((chave) => PROIBIDA.test(chave))).toEqual([]);
});

function alvoLinhas(): string {
  return `/folha/competencias/${competenciaA}/linhas`;
}
