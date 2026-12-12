import { randomUUID } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { AuditoriaService } from '../src/auditoria/auditoria.service';
import { ModulosService } from '../src/modulos/modulos.service';
import { hojeEmSaoPaulo, somarDias } from '../src/comum/datas';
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

// Bloqueio duro nos 4 choke points (plano fase 2, task 11), nos dois sentidos: ausencia
// sobre afastamento e afastamento sobre ferias. Escritorio so-FERIAS (sem DP) continua com
// o comportamento da fase 1: bloqueio nenhum. O modulo FERIAS esta ligado nos dois; o DP
// so no A. Datas todas relativas a hoje.
const modulos = new ModulosService(new AuditoriaService());
type Sessao = { cookie: string; csrf: string };
let app: NestExpressApplication;
let escDp: string;
let escSoFerias: string;
let escritorios: string[];
let adminDp: Sessao;
let adminSoFerias: Sessao;
let usuarioDp: string;
let usuarioSoFerias: string;
let empresaDp: string;
let empresaSoFerias: string;

async function entrar(email: string): Promise<Sessao> {
  const res = await login(app, email).expect(200);
  return { cookie: cookiesSessao(res), csrf: csrfDe(res) };
}

function enviar(
  metodo: 'get' | 'post' | 'patch',
  url: string,
  sessao: Sessao,
  corpo?: object,
) {
  const chamada = request(app.getHttpServer())
    [metodo](url)
    .set('Origin', ORIGEM_TESTE)
    .set('Cookie', sessao.cookie);
  if (metodo !== 'get') {
    return chamada.set('x-csrf-token', sessao.csrf).send(corpo ?? {});
  }
  return chamada;
}

function mensagem(res: request.Response): string {
  return (res.body as { message?: string }).message ?? '';
}

async function criarVinculo(
  escritorioId: string,
  empresaClienteId: string,
  usuarioId: string,
): Promise<string> {
  return tenant.run(
    escritorioId,
    async (tx) => {
      const pessoa = await tx.pessoa.create({
        data: {
          escritorioId,
          nome: `Bloqueio ${randomUUID().slice(0, 8)}`,
        },
      });
      const vinculo = await tx.vinculo.create({
        data: {
          escritorioId,
          empresaClienteId,
          pessoaId: pessoa.id,
          cargo: 'Operador',
          dataAdmissao: new Date('2023-01-05T00:00:00Z'),
          criadoPorId: usuarioId,
        },
      });
      return vinculo.id;
    },
    { usuarioId },
  );
}

// Dado semeado a mao: os cenarios precisam de linhas que as rotas (agora com bloqueio)
// nao deixariam nascer na ordem certa.
async function semearAfastamento(
  escritorioId: string,
  empresaClienteId: string,
  vinculoId: string,
  usuarioId: string,
  inicio: string,
  fim: string | null,
): Promise<string> {
  return tenant.run(
    escritorioId,
    async (tx) => {
      const criado = await tx.afastamento.create({
        data: {
          id: randomUUID(),
          escritorioId,
          empresaClienteId,
          vinculoId,
          especieCifrada: 'semente-sem-cifra',
          inicio: new Date(`${inicio}T00:00:00Z`),
          fim: fim === null ? null : new Date(`${fim}T00:00:00Z`),
          criadoPorId: usuarioId,
        },
        select: { id: true },
      });
      return criado.id;
    },
    { usuarioId },
  );
}

async function semearAusencia(
  escritorioId: string,
  vinculoId: string,
  usuarioId: string,
  tipo: 'FERIAS',
  situacao: 'PREVISTA' | 'REGISTRADA',
  inicio: string,
  fim: string,
): Promise<string> {
  return tenant.run(
    escritorioId,
    async (tx) => {
      const criada = await tx.ausencia.create({
        data: {
          id: randomUUID(),
          escritorioId,
          vinculoId,
          tipo,
          inicio: new Date(`${inicio}T00:00:00Z`),
          fim: new Date(`${fim}T00:00:00Z`),
          situacao,
          origem: 'DIRETA',
          criadoPorId: usuarioId,
        },
        select: { id: true },
      });
      return criada.id;
    },
    { usuarioId },
  );
}

beforeAll(async () => {
  const emailA = `dp-blk-a-${randomUUID()}@teste.com`;
  const emailB = `dp-blk-b-${randomUUID()}@teste.com`;
  const a = await criarEscritorio('DP-BLK A');
  const b = await criarEscritorio('DP-BLK B');
  escritorios = [a, b];
  escDp = a;
  escSoFerias = b;
  usuarioDp = (
    await criarUsuario(a, { nome: 'Adm A', email: emailA, papel: 'ADMIN' })
  ).id;
  usuarioSoFerias = (
    await criarUsuario(b, { nome: 'Adm B', email: emailB, papel: 'ADMIN' })
  ).id;
  await tenant.run(
    a,
    async (tx) => {
      const ator = { escritorioId: a, usuarioId: usuarioDp };
      await modulos.ligar(tx, ator, 'PESSOAS');
      await modulos.ligar(tx, ator, 'FERIAS');
      await modulos.ligar(tx, ator, 'DP');
      const empresa = await tx.empresaCliente.create({
        data: { escritorioId: a, nome: 'Empresa BLK', cnpj: '11222333000247' },
      });
      empresaDp = empresa.id;
    },
    { usuarioId: usuarioDp },
  );
  await tenant.run(
    b,
    async (tx) => {
      const ator = { escritorioId: b, usuarioId: usuarioSoFerias };
      await modulos.ligar(tx, ator, 'PESSOAS');
      await modulos.ligar(tx, ator, 'FERIAS');
      const empresa = await tx.empresaCliente.create({
        data: {
          escritorioId: b,
          nome: 'Empresa BLK B',
          cnpj: '11222333000247',
        },
      });
      empresaSoFerias = empresa.id;
    },
    { usuarioId: usuarioSoFerias },
  );
  app = await criarApp();
  adminDp = await entrar(emailA);
  adminSoFerias = await entrar(emailB);
});

afterAll(async () => {
  await app?.close();
  await apagarEscritorios(escritorios);
  await prisma.$disconnect();
});

describe('ausencias sobre afastamento: bloqueio duro (DP ligado)', () => {
  it('ferias sobre afastamento aberto dao 409', async () => {
    const hoje = hojeEmSaoPaulo(new Date());
    const vinculo = await criarVinculo(escDp, empresaDp, usuarioDp);
    await semearAfastamento(
      escDp,
      empresaDp,
      vinculo,
      usuarioDp,
      somarDias(hoje, -5),
      null,
    );
    const res = await enviar('post', '/ausencias', adminDp, {
      vinculoId: vinculo,
      tipo: 'FERIAS',
      inicio: somarDias(hoje, 1),
      fim: somarDias(hoje, 20),
    }).expect(409);
    expect(mensagem(res)).toBe('vinculo tem afastamento em andamento');
  });

  it('redatarem ferias ja criada para cima do afastamento dao 409', async () => {
    const hoje = hojeEmSaoPaulo(new Date());
    const vinculo = await criarVinculo(escDp, empresaDp, usuarioDp);
    const feriasId = await semearAusencia(
      escDp,
      vinculo,
      usuarioDp,
      'FERIAS',
      'PREVISTA',
      somarDias(hoje, 40),
      somarDias(hoje, 50),
    );
    await semearAfastamento(
      escDp,
      empresaDp,
      vinculo,
      usuarioDp,
      somarDias(hoje, -5),
      somarDias(hoje, -1),
    );
    const res = await enviar('patch', `/ausencias/${feriasId}`, adminDp, {
      inicio: somarDias(hoje, -3),
      fim: somarDias(hoje, 3),
    }).expect(409);
    expect(mensagem(res)).toBe('vinculo tem afastamento em andamento');
  });

  it('atestado sobre afastamento aberto da 409 de cobertura', async () => {
    const hoje = hojeEmSaoPaulo(new Date());
    const vinculo = await criarVinculo(escDp, empresaDp, usuarioDp);
    await semearAfastamento(
      escDp,
      empresaDp,
      vinculo,
      usuarioDp,
      somarDias(hoje, -5),
      null,
    );
    const res = await enviar('post', '/ausencias', adminDp, {
      vinculoId: vinculo,
      tipo: 'ATESTADO',
      inicio: somarDias(hoje, -2),
      fim: somarDias(hoje, 1),
    }).expect(409);
    expect(mensagem(res)).toBe('periodo ja coberto por afastamento');
  });
});

describe('atestado sobre ferias em gozo: alerta, criacao segue', () => {
  it('POST atestado sobre ferias REGISTRADA devolve 201 com alerta', async () => {
    const hoje = hojeEmSaoPaulo(new Date());
    const vinculo = await criarVinculo(escDp, empresaDp, usuarioDp);
    const ferias = (
      await enviar('post', '/ausencias', adminDp, {
        vinculoId: vinculo,
        tipo: 'FERIAS',
        inicio: somarDias(hoje, 1),
        fim: somarDias(hoje, 20),
      }).expect(201)
    ).body as { id: string };
    await enviar('post', `/ausencias/${ferias.id}/registrar`, adminDp).expect(
      200,
    );
    const res = await enviar('post', '/ausencias', adminDp, {
      vinculoId: vinculo,
      tipo: 'ATESTADO',
      inicio: somarDias(hoje, 5),
      fim: somarDias(hoje, 7),
    }).expect(201);
    expect(mensagem(res)).toBe('');
    expect(res.body).toMatchObject({
      alerta: 'atestado durante ferias: regra matizada, conferir com contador',
    });
  });

  it('redatarem atestado para cima de ferias em gozo devolve 200 com alerta', async () => {
    const hoje = hojeEmSaoPaulo(new Date());
    const vinculo = await criarVinculo(escDp, empresaDp, usuarioDp);
    const ferias = (
      await enviar('post', '/ausencias', adminDp, {
        vinculoId: vinculo,
        tipo: 'FERIAS',
        inicio: somarDias(hoje, 10),
        fim: somarDias(hoje, 25),
      }).expect(201)
    ).body as { id: string };
    await enviar('post', `/ausencias/${ferias.id}/registrar`, adminDp).expect(
      200,
    );
    const atestado = (
      await enviar('post', '/ausencias', adminDp, {
        vinculoId: vinculo,
        tipo: 'ATESTADO',
        inicio: somarDias(hoje, 60),
        fim: somarDias(hoje, 62),
      }).expect(201)
    ).body as { id: string };
    expect(atestado.alerta).toBeUndefined();
    const res = await enviar('patch', `/ausencias/${atestado.id}`, adminDp, {
      inicio: somarDias(hoje, 12),
      fim: somarDias(hoje, 14),
    }).expect(200);
    expect(res.body).toMatchObject({
      alerta: 'atestado durante ferias: regra matizada, conferir com contador',
    });
  });
});

describe('aprovar pedido e o lado DP: bloqueio nos outros dois pontos', () => {
  it('aprovar pedido de ferias criado antes do afastamento da 409 e o pedido segue PEDIDA', async () => {
    const hoje = hojeEmSaoPaulo(new Date());
    const vinculo = await criarVinculo(escDp, empresaDp, usuarioDp);
    const pedido = (
      await enviar('post', '/ausencias/pedidos', adminDp, {
        vinculoId: vinculo,
        tipo: 'FERIAS',
        inicio: somarDias(hoje, 1),
        fim: somarDias(hoje, 20),
      }).expect(201)
    ).body as { id: string };
    await enviar('post', '/dp/afastamentos', adminDp, {
      vinculoId: vinculo,
      especie: 'AUXILIO_DOENCA',
      inicio: somarDias(hoje, -5),
    }).expect(201);
    const res = await enviar(
      'post',
      `/ausencias/${pedido.id}/aprovar`,
      adminDp,
    ).expect(409);
    expect(mensagem(res)).toBe('vinculo tem afastamento em andamento');
    const lista = (
      await enviar('get', '/ausencias/pedidos', adminDp).expect(200)
    ).body as { itens: { id: string; situacao: string }[] };
    expect(lista.itens.find((i) => i.id === pedido.id)?.situacao).toBe(
      'PEDIDA',
    );
  });

  it('afastamento sobre ferias agendada da 409 (aberto e fechado)', async () => {
    const hoje = hojeEmSaoPaulo(new Date());
    const vinculo = await criarVinculo(escDp, empresaDp, usuarioDp);
    await enviar('post', '/ausencias', adminDp, {
      vinculoId: vinculo,
      tipo: 'FERIAS',
      inicio: somarDias(hoje, 10),
      fim: somarDias(hoje, 20),
    }).expect(201);
    const aberto = await enviar('post', '/dp/afastamentos', adminDp, {
      vinculoId: vinculo,
      especie: 'AUXILIO_DOENCA',
      inicio: somarDias(hoje, 5),
    }).expect(409);
    expect(mensagem(aberto)).toBe('vinculo tem ferias agendada ou em gozo');
    const fechado = await enviar('post', '/dp/afastamentos', adminDp, {
      vinculoId: vinculo,
      especie: 'AUXILIO_DOENCA',
      inicio: somarDias(hoje, 15),
      fim: somarDias(hoje, 25),
    }).expect(409);
    expect(mensagem(fechado)).toBe('vinculo tem ferias agendada ou em gozo');
  });

  it('encerrar com fim que alcanga ferias gozada da 409; fim antes dela passa', async () => {
    const hoje = hojeEmSaoPaulo(new Date());
    const vinculo = await criarVinculo(escDp, empresaDp, usuarioDp);
    const afastamentoId = (
      (
        await enviar('post', '/dp/afastamentos', adminDp, {
          vinculoId: vinculo,
          especie: 'AUXILIO_DOENCA',
          inicio: somarDias(hoje, -30),
        }).expect(201)
      ).body as { id: string }
    ).id;
    // ferias semeada a mao: nenhuma rota deixaria nascer ferias sobre afastamento aberto.
    await semearAusencia(
      escDp,
      vinculo,
      usuarioDp,
      'FERIAS',
      'REGISTRADA',
      somarDias(hoje, -5),
      somarDias(hoje, 5),
    );
    const res = await enviar(
      'patch',
      `/dp/afastamentos/${afastamentoId}/fim`,
      adminDp,
      { fim: somarDias(hoje, 1) },
    ).expect(409);
    expect(mensagem(res)).toBe('vinculo tem ferias agendada ou em gozo');
    await enviar('patch', `/dp/afastamentos/${afastamentoId}/fim`, adminDp, {
      fim: somarDias(hoje, -10),
    }).expect(200);
  });

  it('prorrogacao que alcanga ferias da 409', async () => {
    const hoje = hojeEmSaoPaulo(new Date());
    const vinculo = await criarVinculo(escDp, empresaDp, usuarioDp);
    const afastamentoId = (
      (
        await enviar('post', '/dp/afastamentos', adminDp, {
          vinculoId: vinculo,
          especie: 'AUXILIO_DOENCA',
          inicio: somarDias(hoje, -40),
          fim: somarDias(hoje, -5),
        }).expect(201)
      ).body as { id: string }
    ).id;
    await semearAusencia(
      escDp,
      vinculo,
      usuarioDp,
      'FERIAS',
      'PREVISTA',
      somarDias(hoje, 1),
      somarDias(hoje, 10),
    );
    const res = await enviar(
      'post',
      `/dp/afastamentos/${afastamentoId}/prorrogacoes`,
      adminDp,
      { inicio: somarDias(hoje, -5), fim: somarDias(hoje, 5) },
    ).expect(409);
    expect(mensagem(res)).toBe('vinculo tem ferias agendada ou em gozo');
  });
});

describe('escritorio so-FERIAS (DP desligado): comportamento da fase 1 volta', () => {
  it('ferias e atestado sobre afastamento semeado passam sem bloqueio nem alerta', async () => {
    const hoje = hojeEmSaoPaulo(new Date());
    const vinculo = await criarVinculo(
      escSoFerias,
      empresaSoFerias,
      usuarioSoFerias,
    );
    await semearAfastamento(
      escSoFerias,
      empresaSoFerias,
      vinculo,
      usuarioSoFerias,
      somarDias(hoje, -5),
      null,
    );
    const ferias = await enviar('post', '/ausencias', adminSoFerias, {
      vinculoId: vinculo,
      tipo: 'FERIAS',
      inicio: somarDias(hoje, 1),
      fim: somarDias(hoje, 20),
    }).expect(201);
    expect((ferias.body as { alerta?: string }).alerta).toBeUndefined();
    const atestado = await enviar('post', '/ausencias', adminSoFerias, {
      vinculoId: vinculo,
      tipo: 'ATESTADO',
      inicio: somarDias(hoje, -4),
      fim: somarDias(hoje, -3),
    }).expect(201);
    expect((atestado.body as { alerta?: string }).alerta).toBeUndefined();
  });
});
