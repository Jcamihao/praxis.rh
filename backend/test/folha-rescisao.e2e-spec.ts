import { randomUUID } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { ModulosService } from '../src/modulos/modulos.service';
import { AuditoriaService } from '../src/auditoria/auditoria.service';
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

/**
 * Task 13: 13o fora da folha (progressao lida das competencias FECHADAS, parcela gravada
 * como evento imutavel), simulacao de rescisao (snapshot, nunca desliga ninguem) e custo
 * por empresa (FGTS/CPP/RAT sobre as bases gravadas, perfil contabeil do item 17).
 *
 * A rota de fechar competencia e da Task 11 e ainda nao esta nesta base: as competencias
 * dos cenarios sao fechadas direto no estado, exatamente o que o fechar grava.
 */

type Sessao = { cookie: string; csrf: string };

const modulos = new ModulosService(new AuditoriaService());
let app: NestExpressApplication;
let escritorioId: string;
let escritorios: string[];
let admin: Sessao;
let adminOutro: Sessao;

// Empresa do 13o (Simples): salario 50.000,00, meses 1-3 fechados.
let empresaDecimoId: string;
let vinculoDecimoId: string;
let reciboParcela1: Record<string, unknown>;
// Empresa OUTRO grau 3 FAP 0,8 (custo com CPP/RAT) que tambem segura o vinculo da rescisao:
// salario 5.000,00, meses 1-3 fechados, abril consolidado/calculado no meio do teste.
let empresaRescisaoId: string;
let vinculoRescisaoId: string;

async function entrar(email: string): Promise<Sessao> {
  const res = await login(app, email).expect(200);
  return { cookie: cookiesSessao(res), csrf: csrfDe(res) };
}

function enviar(
  metodo: 'post' | 'patch',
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

function mensagem(res: request.Response): string {
  return (res.body as { message?: string }).message ?? '';
}

const corpo = <T>(res: request.Response): T => res.body as T;

async function funcionario(params: {
  empresaClienteId: string;
  nome: string;
  salarioCentavos: number;
}): Promise<string> {
  const criado = await tenant.run(
    escritorioId,
    async (tx) => {
      const pessoa = await tx.pessoa.create({
        data: { escritorioId, nome: params.nome },
      });
      const vinculo = await tx.vinculo.create({
        data: {
          escritorioId,
          empresaClienteId: params.empresaClienteId,
          pessoaId: pessoa.id,
          cargo: 'Auxiliar',
          dataAdmissao: new Date('2026-01-02T00:00:00Z'),
          criadoPorId: adminUsuarioId,
        },
      });
      await tx.jornadaVinculo.create({
        data: {
          escritorioId,
          vinculoId: vinculo.id,
          entradaPrevistaMin: 540,
          jornadaDiariaMin: 480,
          diasUteis: 62,
        },
      });
      return vinculo.id;
    },
    { usuarioId: adminUsuarioId },
  );
  await request(app.getHttpServer())
    .put(`/folha/mestres/${criado}`)
    .set('Origin', ORIGEM_TESTE)
    .set('Cookie', admin.cookie)
    .set('x-csrf-token', admin.csrf)
    .send({
      cbo: '415105',
      salario: { valorCentavos: params.salarioCentavos, desde: '2026-01-02' },
    })
    .expect(200);
  return criado;
}

/** Abre, consolida e calcula a competencia; fechar (Task 11) aqui e o mesmo estado gravado. */
async function competenciaProcessada(
  empresaClienteId: string,
  mes: number,
  fechar: boolean,
): Promise<string> {
  const criada = await enviar('post', '/folha/competencias', admin, {
    empresaClienteId,
    ano: 2026,
    mes,
  }).expect(201);
  const id = (criada.body as { id: string }).id;
  await enviar('post', `/folha/competencias/${id}/consolidar`, admin).expect(
    201,
  );
  await enviar('post', `/folha/competencias/${id}/calcular`, admin).expect(201);
  if (fechar) {
    await tenant.run(
      escritorioId,
      (tx) =>
        tx.competenciaFolha.update({
          where: { id },
          data: { estado: 'FECHADA', fechadaEm: new Date() },
        }),
      { usuarioId: adminUsuarioId },
    );
  }
  return id;
}

let adminUsuarioId: string;

beforeAll(async () => {
  const emailAdmin = `rescisao-${randomUUID()}@teste.com`;
  const emailOutro = `rescisao-outro-${randomUUID()}@teste.com`;
  escritorioId = await criarEscritorio('Rescisao');
  const outroId = await criarEscritorio('Rescisao B');
  escritorios = [escritorioId, outroId];
  const ator = {
    escritorioId,
    usuarioId: (
      await criarUsuario(escritorioId, {
        nome: 'Admin Rescisao',
        email: emailAdmin,
        papel: 'ADMIN',
      })
    ).id,
  };
  adminUsuarioId = ator.usuarioId;
  await criarUsuario(outroId, {
    nome: 'Admin B',
    email: emailOutro,
    papel: 'ADMIN',
  });
  const atorB = {
    escritorioId: outroId,
    usuarioId: (
      await criarUsuario(outroId, {
        nome: 'Analista B',
        email: `rescisao-b2-${randomUUID()}@teste.com`,
        papel: 'ADMIN',
      })
    ).id,
  };
  await tenant.run(
    outroId,
    async (tx) => {
      await modulos.ligar(tx, atorB, 'PESSOAS');
      await modulos.ligar(tx, atorB, 'PONTO');
      await modulos.ligar(tx, atorB, 'FOLHA');
    },
    { usuarioId: atorB.usuarioId },
  );
  await tenant.run(
    escritorioId,
    async (tx) => {
      await modulos.ligar(tx, ator, 'PESSOAS');
      await modulos.ligar(tx, ator, 'PONTO');
      await modulos.ligar(tx, ator, 'FOLHA');
      const decimo = await tx.empresaCliente.create({
        data: {
          escritorioId,
          nome: 'Empresa Decimo Terceiro',
          cnpj: '11222333000192',
          regimeTributario: 'SIMPLES',
        },
      });
      empresaDecimoId = decimo.id;
      const rescisao = await tx.empresaCliente.create({
        data: {
          escritorioId,
          nome: 'Empresa Rescisao Simulada',
          cnpj: '11222333000193',
          regimeTributario: 'OUTRO',
          grauRisco: 3,
          fap: '0.8000',
        },
      });
      empresaRescisaoId = rescisao.id;
    },
    { usuarioId: ator.usuarioId },
  );

  app = await criarApp();
  admin = await entrar(emailAdmin);
  adminOutro = await entrar(emailOutro);

  vinculoDecimoId = await funcionario({
    empresaClienteId: empresaDecimoId,
    nome: 'Trabalhador Decimo',
    salarioCentavos: 5_000_000,
  });
  vinculoRescisaoId = await funcionario({
    empresaClienteId: empresaRescisaoId,
    nome: 'Trabalhador Rescisao',
    salarioCentavos: 500_000,
  });
  for (const mes of [1, 2, 3]) {
    await competenciaProcessada(empresaDecimoId, mes, true);
    await competenciaProcessada(empresaRescisaoId, mes, true);
  }
}, 120_000);

afterAll(async () => {
  await app?.close();
  await apagarEscritorios(escritorios);
  await prisma.$disconnect();
});

// ─── 13o ───

it('progressao: avos e valor das competencias fechadas (3 avos sobre 50.000,00)', async () => {
  const res = await ler(
    `/folha/decimo-terceiro/progressao?empresaClienteId=${empresaDecimoId}&ano=2026`,
    admin,
  ).expect(200);
  expect(res.headers['cache-control']).toBe('no-store');
  const lista = corpo<{
    itens: {
      vinculoId: string;
      avos: number;
      valor: number;
      pendencias: number[];
    }[];
  }>(res);
  expect(lista.itens).toEqual([
    {
      vinculoId: vinculoDecimoId,
      avos: 3,
      valor: 1_250_000,
      pendencias: [],
      erro: null,
    },
  ]);
});

it('segunda sem primeira registrada bloqueia inclusive com saldo apurável', async () => {
  const resposta = await enviar(
    'post',
    '/folha/decimo-terceiro/parcelas',
    admin,
    {
      vinculoId: vinculoDecimoId,
      ano: 2026,
      parcela: 2,
    },
  ).expect(422);
  expect(mensagem(resposta)).toBe('primeira parcela do decimo nao lancada');
});

it('parcela 1 lancada sem descontos (adiantado)', async () => {
  const res = await enviar('post', '/folha/decimo-terceiro/parcelas', admin, {
    vinculoId: vinculoDecimoId,
    ano: 2026,
    parcela: 1,
  }).expect(201);
  reciboParcela1 = corpo<Record<string, unknown>>(res);
  expect(reciboParcela1).toMatchObject({
    vinculoId: vinculoDecimoId,
    avos: 3,
    valorBruto: 1_250_000,
    valorParcela: 625_000,
    inss: 0,
    irrf: 0,
    liquido: 625_000,
  });
});

it('parcelas: o GET devolve a parcela 1 lancada, com o mesmo recibo do POST', async () => {
  const res = await ler(
    `/folha/decimo-terceiro/parcelas?empresaClienteId=${empresaDecimoId}&ano=2026`,
    admin,
  ).expect(200);
  expect(res.headers['cache-control']).toBe('no-store');
  const lista = corpo<{ itens: Record<string, unknown>[] }>(res).itens;
  expect(lista.map((item) => item.parcela)).toEqual([1]);
  expect(lista[0]).toMatchObject(reciboParcela1);
});

it('parcela 1 repetida: 409 decimo ja lancado', async () => {
  const res = await enviar('post', '/folha/decimo-terceiro/parcelas', admin, {
    vinculoId: vinculoDecimoId,
    ano: 2026,
    parcela: 1,
  }).expect(409);
  expect(mensagem(res)).toBe('decimo ja lancado');
});

it('parcela 2 desconta a primeira paga após mudança no salário e preserva o evento original', async () => {
  await request(app.getHttpServer())
    .put(`/folha/mestres/${vinculoDecimoId}`)
    .set('Origin', ORIGEM_TESTE)
    .set('Cookie', admin.cookie)
    .set('x-csrf-token', admin.csrf)
    .send({
      cbo: '415105',
      salario: { valorCentavos: 6_000_000, desde: '2026-04-01' },
    })
    .expect(200);
  const res = await enviar('post', '/folha/decimo-terceiro/parcelas', admin, {
    vinculoId: vinculoDecimoId,
    ano: 2026,
    parcela: 2,
  }).expect(201);
  const recibo = corpo<{
    valorParcela: number;
    inss: number;
    irrf: number;
    liquido: number;
  }>(res);
  expect(recibo.valorParcela).toBe(875_000);
  const primeira = await tenant.run(escritorioId, (tx) =>
    tx.eventoDecimoTerceiro.findFirstOrThrow({
      where: {
        escritorioId,
        vinculoId: vinculoDecimoId,
        ano: 2026,
        parcela: 1,
      },
    }),
  );
  expect(primeira.valorParcela).toBe(625_000);
  expect(recibo.inss).toBeGreaterThan(0);
  expect(recibo.irrf).toBeGreaterThan(0);
  expect(recibo.liquido).toBe(recibo.valorParcela - recibo.inss - recibo.irrf);
});

it('evento de 13o e imutavel: o papel app nao atualiza a tabela', async () => {
  await expect(
    prisma.$executeRawUnsafe(
      `UPDATE "EventoDecimoTerceiro" SET "inss" = 0 WHERE "escritorioId" = $1`,
      escritorioId,
    ),
  ).rejects.toThrow();
});

// ─── Rescisao simulada ───

type RescisaoPayload = Record<string, unknown>;
const dtoRescisao = (extra: RescisaoPayload = {}): RescisaoPayload => ({
  vinculoId: vinculoRescisaoId,
  tipo: 'SEM_JUSTA_CAUSA',
  aviso: 'TRABALHADO',
  dataDesligamento: '2026-04-15',
  saldoSalariosDias: 15,
  feriasVencidasDias: 0,
  feriasVencidasForaDoConcessivo: false,
  avosFeriasProporcionais: 4,
  saldoFgtsCentavos: 400_000,
  ...extra,
});

it('abril sem folha processada: 422 decimo com meses sem dado de variaveis', async () => {
  const res = await enviar(
    'post',
    '/folha/rescisoes/simular',
    admin,
    dtoRescisao(),
  ).expect(422);
  expect(mensagem(res)).toBe('decimo com meses sem dado de variaveis');
});

it('simular apos calcular abril: verbas do ciclo completo, nada gravado', async () => {
  await competenciaProcessada(empresaRescisaoId, 4, false);
  const res = await enviar(
    'post',
    '/folha/rescisoes/simular',
    admin,
    dtoRescisao(),
  ).expect(201);
  const resultado = corpo<{
    verbas: { codigo: string; evento: string; valor: number }[];
    proventos: number;
    deducoes: number;
    liquido: number;
    multaFgts40: number;
  }>(res);
  const verba = (codigo: string) =>
    resultado.verbas.find((v) => v.codigo === codigo);
  expect(verba('SALDO_SALARIO')).toMatchObject({ valor: 250_000 });
  expect(verba('DECIMO_PROPORCIONAL')).toMatchObject({ valor: 166_667 });
  expect(verba('FERIAS_PROPORCIONAIS')).toMatchObject({ valor: 222_222 });
  expect(verba('AVISO_INDENIZADO')).toBeUndefined();
  expect(resultado.deducoes).toBeGreaterThan(0);
  expect(resultado.liquido).toBe(resultado.proventos - resultado.deducoes);
  // Multa minima com saldo de FGTS de 4.000,00: 40% do saldo, mais a parte sobre a base.
  expect(resultado.multaFgts40).toBeGreaterThanOrEqual(160_000);

  const simuladas = await tenant.run(
    escritorioId,
    (tx) => tx.rescisaoCalculo.count({ where: { escritorioId } }),
    { usuarioId: adminUsuarioId },
  );
  expect(simuladas).toBe(0);
});

it('aviso indenizado projeta 13o e ferias (avos +1) e a indenizacao entra no bruto', async () => {
  const res = await enviar(
    'post',
    '/folha/rescisoes/simular',
    admin,
    dtoRescisao({ aviso: 'INDENIZADO' }),
  ).expect(201);
  const verbas = corpo<{ verbas: { codigo: string; valor: number }[] }>(
    res,
  ).verbas;
  const verba = (codigo: string) => verbas.find((v) => v.codigo === codigo);
  expect(verba('AVISO_INDENIZADO')?.valor).toBe(500_000);
  expect(verba('DECIMO_PROPORCIONAL')?.valor).toBe(208_333);
  expect(verba('FERIAS_PROPORCIONAIS')?.valor).toBe(277_778);
});

it('acordo e data antes da admissao: 422 com mensagens estaveis', async () => {
  const acordo = await enviar(
    'post',
    '/folha/rescisoes/simular',
    admin,
    dtoRescisao({ tipo: 'ACORDO' }),
  ).expect(422);
  expect(mensagem(acordo)).toBe(
    'rescisao por acordo depende de definicao do contador',
  );
  const antes = await enviar(
    'post',
    '/folha/rescisoes/simular',
    admin,
    dtoRescisao({ dataDesligamento: '2026-01-01' }),
  ).expect(422);
  expect(mensagem(antes)).toBe('desligamento antes da admissao');
});

it('corpo fora do DTO: 400 do ValidationPipe (o DTO e validado de verdade)', async () => {
  // Sem o DTO em runtime (import type) isso passaria do pipe e viraria 422 do service.
  await enviar(
    'post',
    '/folha/rescisoes/simular',
    admin,
    dtoRescisao({ tipo: 'UNIAO_ESTAVEL', saldoSalariosDias: 99 }),
  ).expect(400);
});

it('gravar guarda o snapshot e nao toca a data de desligamento do vinculo', async () => {
  const res = await enviar(
    'post',
    '/folha/rescisoes',
    admin,
    dtoRescisao(),
  ).expect(201);
  const recibo = corpo<{
    id: string;
    tipo: string;
    dataDesligamento: string;
    resultado: { liquido: number };
  }>(res);
  expect(recibo.tipo).toBe('SEM_JUSTA_CAUSA');
  expect(recibo.dataDesligamento).toBe('2026-04-15');

  const apos = await tenant.run(
    escritorioId,
    async (tx) => {
      const gravado = await tx.rescisaoCalculo.findUnique({
        where: { id: recibo.id },
      });
      const vinculo = await tx.vinculo.findUnique({
        where: { id: vinculoRescisaoId },
        select: { dataDesligamento: true },
      });
      return { gravado, vinculo };
    },
    { usuarioId: adminUsuarioId },
  );
  const snapshot = apos.gravado?.resultado as {
    aviso: string;
    entrada: { saldoSalariosDias: number };
    resultado: { liquido: number };
  };
  expect(snapshot.aviso).toBe('TRABALHADO');
  expect(snapshot.entrada.saldoSalariosDias).toBe(15);
  expect(snapshot.resultado.liquido).toBe(recibo.resultado.liquido);
  expect(apos.vinculo?.dataDesligamento).toBeNull();
});

// ─── Custo por empresa ───

it('custo da empresa do Simples: FGTS 8% e CPP/RAT zero', async () => {
  const res = await ler(
    `/folha/empresas/${empresaDecimoId}/custos?ano=2026`,
    admin,
  ).expect(200);
  const custo = corpo<{
    competenciasFechadas: number;
    totais: { baseFgts: number };
    encargos: {
      simples: boolean;
      fgts8: number;
      cpp20: number;
      rat: number;
      total: number;
    };
  }>(res);
  expect(custo.competenciasFechadas).toBe(3);
  expect(custo.encargos).toEqual({
    simples: true,
    fgts8: Math.round(custo.totais.baseFgts * 0.08),
    cpp20: 0,
    rat: 0,
    total: Math.round(custo.totais.baseFgts * 0.08),
  });
});

it('custo da empresa OUTRO: CPP 20% e RAT grau 3 x FAP 0,8 sobre a base INSS', async () => {
  const res = await ler(
    `/folha/empresas/${empresaRescisaoId}/custos?ano=2026`,
    admin,
  ).expect(200);
  const custo = corpo<{
    totais: { baseInss: number; baseFgts: number };
    encargos: { simples: boolean; fgts8: number; cpp20: number; rat: number };
  }>(res);
  // O teto da tabela 2026 morde cada linha (mesmo golden do calculo), nao a soma.
  expect(custo.totais.baseInss).toBe(1_477_273);
  expect(custo.encargos).toMatchObject({
    simples: false,
    cpp20: Math.round(custo.totais.baseInss * 0.2),
    rat: Math.round(custo.totais.baseInss * 0.024), // 3% x FAP 0,8
    fgts8: Math.round(custo.totais.baseFgts * 0.08),
  });
});

// ─── Isolamento ───

it('outro escritorio nao ve nada: 404 em progressao, parcelas, custo, simulacao e parcela', async () => {
  await ler(
    `/folha/decimo-terceiro/progressao?empresaClienteId=${empresaDecimoId}&ano=2026`,
    adminOutro,
  ).expect(404);
  await ler(
    `/folha/empresas/${empresaRescisaoId}/custos?ano=2026`,
    adminOutro,
  ).expect(404);
  await enviar(
    'post',
    '/folha/rescisoes/simular',
    adminOutro,
    dtoRescisao(),
  ).expect(404);
  await ler(
    `/folha/decimo-terceiro/parcelas?empresaClienteId=${empresaDecimoId}&ano=2026`,
    adminOutro,
  ).expect(404);
  await enviar('post', '/folha/decimo-terceiro/parcelas', adminOutro, {
    vinculoId: vinculoDecimoId,
    ano: 2026,
    parcela: 1,
  }).expect(404);
});
