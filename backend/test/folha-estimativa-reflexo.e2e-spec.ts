import { randomUUID } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import type { Prisma } from '@prisma/client';
import { CriptografiaService } from '../src/criptografia/criptografia.service';
import { CalculoService } from '../src/folha/calculo.service';
import { ModulosService } from '../src/modulos/modulos.service';
import { AuditoriaService } from '../src/auditoria/auditoria.service';
import { PessoasService } from '../src/pessoas/pessoas.service';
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

type Sessao = { cookie: string; csrf: string };
type Estimativa = {
  competencias: {
    ano: number;
    mes: number;
    diasAfetados: number;
    deltaDsrCentavos: number;
    deltaVtCentavos: number;
    deltaInssCentavos: number;
  }[];
  avisos: string[];
};

const modulos = new ModulosService(new AuditoriaService());
let app: NestExpressApplication;
let escritorioId: string;
let escritorios: string[];
let admin: Sessao;
let adminOutro: Sessao;
let empresaClienteId: string;
let vinculoId: string;
let usuarioAdminId: string;
let competenciaMarcoId: string;
let pedidoFaltaId: string;
let pedidoViradaId: string;
let pedidoFechadoId: string;

async function entrar(email: string): Promise<Sessao> {
  const res = await login(app, email).expect(200);
  return { cookie: cookiesSessao(res), csrf: csrfDe(res) };
}

function enviar(url: string, sessao: Sessao, corpo = {}) {
  return request(app.getHttpServer())
    .post(url)
    .set('Origin', ORIGEM_TESTE)
    .set('Cookie', sessao.cookie)
    .set('x-csrf-token', sessao.csrf)
    .send(corpo);
}

const estimar = (pedidoId: string, sessao: Sessao) =>
  enviar(`/ausencias/pedidos/${pedidoId}/estimativa-reflexo`, sessao);

// Contagens de tabelas que a estimativa nao pode mexer (escrita de folha, consolidacao e auditoria de escrita).
async function escritas(): Promise<number[]> {
  return tenant.run(escritorioId, async (tx) => [
    await tx.folhaLinha.count({ where: { escritorioId } }),
    await tx.folhaVerba.count({ where: { escritorioId } }),
    await tx.consolidacaoVinculo.count({ where: { escritorioId } }),
    await tx.auditoria.count({ where: { escritorioId, acao: { not: 'LEU' } } }),
  ]);
}

async function criarVinculoNoBanco(
  tx: Prisma.TransactionClient,
  empresaId: string,
  pessoaId: string,
  criadoPorId: string,
): Promise<string> {
  const vinculo = await tx.vinculo.create({
    data: {
      escritorioId,
      empresaClienteId: empresaId,
      pessoaId,
      cargo: 'Auxiliar',
      dataAdmissao: new Date('2025-01-02T00:00:00Z'),
      criadoPorId,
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
}

// Vinculo sem mestre entra so depois do calculo: sem mestre a consolidacao/calculo do escritorio da 404.
async function criarVinculoSemMestre(): Promise<string> {
  const pessoa = await app
    .get(PessoasService, { strict: false })
    .criar(escritorioId, usuarioAdminId, 'Sem Mestre Estimativa');
  return tenant.run(
    escritorioId,
    (tx) =>
      criarVinculoNoBanco(tx, empresaClienteId, pessoa.id, usuarioAdminId),
    { usuarioId: usuarioAdminId },
  );
}

beforeAll(async () => {
  const emailAdmin = `estimativa-${randomUUID()}@teste.com`;
  escritorioId = await criarEscritorio('Estimativa Reflexo');
  const outroId = await criarEscritorio('Estimativa Reflexo B');
  escritorios = [escritorioId, outroId];
  const ator = {
    escritorioId,
    usuarioId: (
      await criarUsuario(escritorioId, {
        nome: 'Admin Estimativa',
        email: emailAdmin,
        papel: 'ADMIN',
      })
    ).id,
  };
  usuarioAdminId = ator.usuarioId;
  const emailOutro = `estimativa-b-${randomUUID()}@teste.com`;
  const atorB = {
    escritorioId: outroId,
    usuarioId: (
      await criarUsuario(outroId, {
        nome: 'Admin B',
        email: emailOutro,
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
      await modulos.ligar(tx, atorB, 'FERIAS');
    },
    { usuarioId: atorB.usuarioId },
  );
  app = await criarApp();
  const pessoaId = (
    await app
      .get(PessoasService, { strict: false })
      .criar(escritorioId, ator.usuarioId, 'Trabalhador Estimativa')
  ).id;
  await tenant.run(
    escritorioId,
    async (tx) => {
      await modulos.ligar(tx, ator, 'PESSOAS');
      await modulos.ligar(tx, ator, 'PONTO');
      await modulos.ligar(tx, ator, 'FOLHA');
      await modulos.ligar(tx, ator, 'FERIAS');
      const empresa = await tx.empresaCliente.create({
        data: {
          escritorioId,
          nome: 'Empresa Estimativa',
          cnpj: '11222333000183',
        },
      });
      empresaClienteId = empresa.id;
      vinculoId = await criarVinculoNoBanco(
        tx,
        empresa.id,
        pessoaId,
        ator.usuarioId,
      );
    },
    { usuarioId: ator.usuarioId },
  );
  admin = await entrar(emailAdmin);
  adminOutro = await entrar(emailOutro);

  await request(app.getHttpServer())
    .put(`/folha/mestres/${vinculoId}`)
    .set('Origin', ORIGEM_TESTE)
    .set('Cookie', admin.cookie)
    .set('x-csrf-token', admin.csrf)
    .send({
      cbo: '415105',
      salario: { valorCentavos: 500_000, desde: '2025-01-02' },
    })
    .expect(200);

  const marco = await enviar('/folha/competencias', admin, {
    empresaClienteId,
    ano: 2026,
    mes: 3,
  }).expect(201);
  competenciaMarcoId = (marco.body as { id: string }).id;
  await enviar('/folha/competencias', admin, {
    empresaClienteId,
    ano: 2026,
    mes: 2,
  }).expect(201);
  await enviar(
    `/folha/competencias/${competenciaMarcoId}/consolidar`,
    admin,
  ).expect(201);
  await enviar(
    `/folha/competencias/${competenciaMarcoId}/calcular`,
    admin,
  ).expect(201);
});

afterAll(async () => {
  await app?.close();
  await apagarEscritorios(escritorios);
  await prisma.$disconnect();
});

it('estimativa de falta de 2 dias: deltas exatos, sem valor absoluto, nada gravado', async () => {
  const pedido = await enviar('/ausencias/pedidos', admin, {
    vinculoId,
    tipo: 'FALTA',
    inicio: '2026-03-09',
    fim: '2026-03-10',
  }).expect(201);
  pedidoFaltaId = (pedido.body as { id: string }).id;
  const antes = await escritas();

  const res = await estimar(pedidoFaltaId, admin).expect(200);
  expect(res.headers['cache-control']).toBe('no-store');
  const corpoRes = res.body as Estimativa;
  // Salario 5.000,00; diasUteisMes 22. FALTA = round(500000*2/22) = 45455; DSR_FALTA = round(1000000/110) = 9091.
  // Base INSS sem falta 500000; com falta 500000-45455-9091 = 445454 (faixa 14%): INSS sem 50151, com 42515.
  expect(corpoRes.competencias).toEqual([
    {
      ano: 2026,
      mes: 3,
      diasAfetados: 2,
      deltaDsrCentavos: -9091,
      deltaVtCentavos: 0,
      deltaInssCentavos: -7636,
    },
  ]);
  expect(corpoRes.avisos).toEqual([]);
  expect(JSON.stringify(corpoRes)).not.toMatch(
    /liquido|baseInss|500000|salario/,
  );
  expect(await escritas()).toEqual(antes);
});

it('pedido que cruza dois meses: competencia sem consolidacao vira aviso', async () => {
  const pedido = await enviar('/ausencias/pedidos', admin, {
    vinculoId,
    tipo: 'FALTA',
    inicio: '2026-02-27',
    fim: '2026-03-02',
  }).expect(201);
  pedidoViradaId = (pedido.body as { id: string }).id;
  const res = await estimar(pedidoViradaId, admin).expect(200);
  const corpoRes = res.body as Estimativa;
  expect(corpoRes.competencias.map((c) => [c.ano, c.mes])).toEqual([[2026, 3]]);
  expect(corpoRes.avisos).toEqual(['sem consolidação: sem estimativa']);
});

it('pedido de FERIAS: resposta coerente e nada gravado', async () => {
  const pedido = await enviar('/ausencias/pedidos', admin, {
    vinculoId,
    tipo: 'FERIAS',
    inicio: '2026-03-02',
    fim: '2026-03-06',
  }).expect(201);
  const antes = await escritas();
  const res = await estimar((pedido.body as { id: string }).id, admin).expect(
    200,
  );
  const corpoRes = res.body as Estimativa;
  expect(corpoRes.competencias).toHaveLength(1);
  expect(corpoRes.competencias[0]).toMatchObject({
    ano: 2026,
    mes: 3,
    diasAfetados: 5,
  });
  for (const campo of [
    'deltaDsrCentavos',
    'deltaVtCentavos',
    'deltaInssCentavos',
  ] as const) {
    expect(Number.isInteger(corpoRes.competencias[0][campo])).toBe(true);
  }
  expect(corpoRes.avisos).toEqual([]);
  expect(await escritas()).toEqual(antes);
});

it('LICENCA, ATESTADO e OUTRO: avisos fixos e a especie nao e decifrada', async () => {
  const cripto = app.get(CriptografiaService, { strict: false });
  const licenca = await enviar('/ausencias/pedidos', admin, {
    vinculoId,
    tipo: 'LICENCA',
    especie: 'AUXILIO_DOENCA',
    inicio: '2026-03-23',
    fim: '2026-03-24',
  }).expect(201);
  const atestado = await enviar('/ausencias/pedidos', admin, {
    vinculoId,
    tipo: 'ATESTADO',
    inicio: '2026-03-25',
    fim: '2026-03-25',
  }).expect(201);
  const outro = await enviar('/ausencias/pedidos', admin, {
    vinculoId,
    tipo: 'OUTRO',
    inicio: '2026-03-26',
    fim: '2026-03-26',
  }).expect(201);

  const espiao = jest.spyOn(cripto, 'decifrar');
  try {
    const resLicenca = await estimar(
      (licenca.body as { id: string }).id,
      admin,
    ).expect(200);
    expect(espiao).not.toHaveBeenCalled();
    expect(resLicenca.body).toEqual({
      competencias: [],
      avisos: ['reflexo de licença não estimado'],
    });
    expect(JSON.stringify(resLicenca.body)).not.toContain('AUXILIO_DOENCA');
    const resAtestado = await estimar(
      (atestado.body as { id: string }).id,
      admin,
    ).expect(200);
    expect(resAtestado.body).toEqual({
      competencias: [],
      avisos: ['reflexo de atestado não estimado'],
    });
    const resOutro = await estimar(
      (outro.body as { id: string }).id,
      admin,
    ).expect(200);
    expect(resOutro.body).toEqual({
      competencias: [],
      avisos: ['reflexo deste tipo não estimado'],
    });
    expect(espiao).not.toHaveBeenCalled();
  } finally {
    espiao.mockRestore();
  }
});

it('escala indisponivel no calculo: 422 legivel, nao 500', async () => {
  const pedido = await enviar('/ausencias/pedidos', admin, {
    vinculoId,
    tipo: 'FALTA',
    inicio: '2026-03-12',
    fim: '2026-03-12',
  }).expect(201);
  const calculo = app.get(CalculoService, { strict: false });
  const espiao = jest
    .spyOn(
      calculo as unknown as { prepararLinha: () => Promise<unknown> },
      'prepararLinha',
    )
    .mockRejectedValueOnce(new Error('escala do vinculo indisponivel'));
  try {
    const res = await estimar((pedido.body as { id: string }).id, admin).expect(
      422,
    );
    expect(JSON.stringify(res.body)).toContain(
      'escala do vinculo indisponivel',
    );
  } finally {
    espiao.mockRestore();
  }
});

it('vinculo sem mestre: 422 legivel', async () => {
  const vinculoSemMestreId = await criarVinculoSemMestre();
  const pedido = await enviar('/ausencias/pedidos', admin, {
    vinculoId: vinculoSemMestreId,
    tipo: 'FALTA',
    inicio: '2026-03-16',
    fim: '2026-03-16',
  }).expect(201);
  const res = await estimar((pedido.body as { id: string }).id, admin).expect(
    422,
  );
  expect(JSON.stringify(res.body)).toContain('mestre de folha incompleto');
});

it('pedido de outro escritorio: 404', async () => {
  await estimar(pedidoFaltaId, adminOutro).expect(404);
});

it('escritorio sem FOLHA ligada: 404', async () => {
  const pedido = await enviar('/ausencias/pedidos', admin, {
    vinculoId,
    tipo: 'FALTA',
    inicio: '2026-03-12',
    fim: '2026-03-12',
  }).expect(201);
  await tenant.run(
    escritorioId,
    (tx) =>
      modulos.desligar(
        tx,
        { escritorioId, usuarioId: usuarioAdminId },
        'FOLHA',
      ),
    { usuarioId: usuarioAdminId },
  );
  try {
    await estimar((pedido.body as { id: string }).id, admin).expect(404);
  } finally {
    await tenant.run(
      escritorioId,
      (tx) =>
        modulos.ligar(tx, { escritorioId, usuarioId: usuarioAdminId }, 'FOLHA'),
      { usuarioId: usuarioAdminId },
    );
  }
});

it('pedido ja aprovado: 409', async () => {
  await request(app.getHttpServer())
    .post(`/ausencias/${pedidoFaltaId}/aprovar`)
    .set('Origin', ORIGEM_TESTE)
    .set('Cookie', admin.cookie)
    .set('x-csrf-token', admin.csrf)
    .expect(200);
  await estimar(pedidoFaltaId, admin).expect(409);
});

it('ausencia lancada direto (nao pedido): 409', async () => {
  const id = await tenant.run(
    escritorioId,
    (tx) =>
      tx.ausencia.create({
        data: {
          escritorioId,
          vinculoId,
          tipo: 'FALTA',
          inicio: new Date('2026-03-13T00:00:00Z'),
          fim: new Date('2026-03-13T00:00:00Z'),
          situacao: 'REGISTRADA',
          origem: 'DIRETA',
          criadoPorId: usuarioAdminId,
        },
        select: { id: true },
      }),
    { usuarioId: usuarioAdminId },
  );
  await estimar(id.id, admin).expect(409);
});

it('pedido com mais de 12 competencias: 422 legivel', async () => {
  const id = await tenant.run(
    escritorioId,
    (tx) =>
      tx.ausencia.create({
        data: {
          escritorioId,
          vinculoId,
          tipo: 'FALTA',
          inicio: new Date('2026-01-01T00:00:00Z'),
          fim: new Date('2027-03-01T00:00:00Z'),
          situacao: 'PEDIDA',
          origem: 'PEDIDO',
          criadoPorId: usuarioAdminId,
        },
        select: { id: true },
      }),
    { usuarioId: usuarioAdminId },
  );
  const res = await estimar(id.id, admin).expect(422);
  expect(JSON.stringify(res.body)).toContain(
    'pedido longo demais para estimativa',
  );
});

it('competencia FECHADA entra so como aviso', async () => {
  const pedido = await enviar('/ausencias/pedidos', admin, {
    vinculoId,
    tipo: 'FALTA',
    inicio: '2026-03-16',
    fim: '2026-03-16',
  }).expect(201);
  pedidoFechadoId = (pedido.body as { id: string }).id;
  await tenant.run(escritorioId, (tx) =>
    tx.competenciaFolha.update({
      where: { id: competenciaMarcoId, escritorioId },
      data: { estado: 'FECHADA', fechadaEm: new Date() },
    }),
  );
  const res = await estimar(pedidoFechadoId, admin).expect(200);
  expect(res.body).toEqual({
    competencias: [],
    avisos: ['mês fechado: ajuste por estorno'],
  });
});

it('caso misto: FECHADA so aviso, ABERTA com consolidacao com delta', async () => {
  await enviar('/folha/competencias', admin, {
    empresaClienteId,
    ano: 2026,
    mes: 2,
  })
    .expect(201)
    .catch(() => undefined);
  const fev = await tenant.run(escritorioId, (tx) =>
    tx.competenciaFolha.findFirstOrThrow({
      where: { escritorioId, empresaClienteId, ano: 2026, mes: 2 },
      select: { id: true },
    }),
  );
  await enviar(`/folha/competencias/${fev.id}/consolidar`, admin).expect(201);
  const pedido = await enviar('/ausencias/pedidos', admin, {
    vinculoId,
    tipo: 'FALTA',
    inicio: '2026-02-26',
    fim: '2026-03-02',
  }).expect(201);
  const res = await estimar((pedido.body as { id: string }).id, admin).expect(
    200,
  );
  const corpoRes = res.body as Estimativa;
  expect(corpoRes.competencias.map((c) => [c.ano, c.mes])).toEqual([[2026, 2]]);
  expect(corpoRes.competencias[0].deltaDsrCentavos).toBeLessThan(0);
  expect(corpoRes.avisos).toEqual(['mês fechado: ajuste por estorno']);
});
